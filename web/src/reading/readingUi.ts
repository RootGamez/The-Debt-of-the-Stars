// Conecta la lectura con el navegador: qué fuente tienes delante, el aviso, las teclas (E leer, R o
// Tab el Registro, Esc cerrar), el panel de lectura, el Registro, los rombos del mundo y los eventos
// que se presencian. La lógica está en readingSession.ts, interaction.ts y registryView.ts (con
// tests); esto lo cubren las pruebas de Playwright (e2e/reading.spec.ts).
import { Vector3, type PerspectiveCamera } from 'three';
import { EYE_HEIGHT } from '../data/movement';
import type { Player } from '../core/player';
import type { LoopSession } from '../core/loopSession';
import { surfaceUp } from '../physics/gravity';
import { lookAlong } from '../physics/surfaceFrame';
import type { Clues } from '../registry/clues';
import {
  INTERACT_RANGE,
  inSight,
  insideRadius,
  nearestInteractable,
  promptLabel,
  verbLabel,
  type Interactable,
} from '../registry/interaction';
import { canGiveNew } from '../registry/knowledge';
import { keyAction } from './keyActions';
import { notebookPages, prologuePages } from '../registry/notebookPages';
import type { TaskItem } from '../game/tasks';
import { buildRegistryView } from '../registry/registryView';
import type { TextSettings } from '../typewriter/textPreferences';
import { createBookButton } from '../ui/bookButton';
import { createInteractPrompt } from '../ui/interactPrompt';
import { createNotice } from '../ui/notice';
import type { PauseOverlay } from '../ui/pauseOverlay';
import { createPuzzlePanel, type CustomReaders } from '../ui/puzzlePanel';
import { createReadingPanel } from '../ui/readingPanel';
import { createRecordingPanel } from '../ui/recordingPanel';
import { createRegistryPanel } from '../ui/registryPanel';
import { WorldDataError } from '../worlds/markers';
import { worldPages, type WorldNames } from '../worlds/worldLog';
import { RecordingPlayback } from './recording';
import type { OpenReading, ReadingSession } from './readingSession';
import type { WorldSources } from './worldSources';
import { t } from '../i18n';

export interface ReadingUiOptions {
  camera: PerspectiveCamera;
  /**
   * Los ojos del explorador, desde donde se alcanza una fuente (por defecto, la cámara). En tercera persona la cámara
   * va unos metros detrás y quedaría fuera del alcance: la dirección sí es la de la cámara.
   */
  eye?: Vector3;
  /** Fuentes del mundo donde empieza el jugador. */
  sources: WorldSources;
  clues: Clues;
  reading: ReadingSession;
  loop: LoopSession;
  overlay: PauseOverlay;
  player: Player;
  touch: boolean;
  /** Dónde va el botón táctil «Leer»/«Coger»…: el dock de los controles táctiles (por defecto, la página). */
  promptParent?: HTMLElement;
  /** Lo que se hace con algunas fuentes además de leerlas (coger el Contrapeso, tirar de la palanca…). */
  actions?: SourceActions;
  /** Lectores de puzle que trae el juego (las ruedas de la cuna, que miran el Contrapeso en vivo). */
  readers?: CustomReaders;
  /** La velocidad del texto y el sonido de letras (Configuración, en la pausa). */
  settings: TextSettings;
  reducedMotion: boolean;
  /** Los mundos nombrados (la bitácora del cuaderno). */
  worldNames: () => WorldNames;
  /**
   * El prólogo: el cuaderno solo muestra las tareas y lo aprendido en casa (sin las preguntas sobre los Ausentes),
   * y T abre la página de las tareas. Fuera del prólogo no se pasa.
   */
  prologue?: { tasks: () => readonly TaskItem[] };
  /** Cada pocas letras escritas, con el tono de quien habla. */
  onLetters?: (pitch: number) => void;
}

/** Lo que se hace con una fuente además de leerla (por ejemplo, examinar el Contrapeso y luego cogerlo). */
export interface SourceActions {
  /** Ya no está (se la llevaron): ni aviso ni rombo. */
  gone(id: string): boolean;
  /**
   * El verbo del aviso si ahora se hace algo con ella ("coger"), o undefined para leerla. `unread`: aún da algo
   * nuevo al leerla (lo normal es leerla primero).
   */
  verb(id: string, unread: boolean): string | undefined;
  run(id: string): void;
  /**
   * Lo que se puede hacer sin apuntar a ninguna fuente, mirando el suelo o una mesa (dejar lo que llevas, coger algo
   * que quedó suelto): el verbo del aviso, o `undefined` si ahora no hay nada que hacer.
   */
  ambient?: { verb(): string | undefined; run(): void };
}

export interface RegistrySnapshot {
  facts: string[];
  conclusions: string[];
  rumors: string[];
  /** Id de la fuente abierta, o null. */
  reading: string | null;
  registryOpen: boolean;
  /** La grabación que suena, o null. */
  recording: { speed: number; clarity: number; understood: boolean } | null;
}

/** Lo que el sonido necesita de la grabación que suena (el murmullo de la voz). */
export interface ListeningState {
  /** Velocidad de la voz respecto a la natural (1 = como se habló). */
  factor: number;
  /** Alguien habla ahora (no es un silencio entre frases). */
  speaking: boolean;
}

export interface ReadingUi {
  /** Una vez por fotograma, con el tiempo en segundos. */
  update(timeSeconds: number): void;
  /** El jugador pasa a otro mundo: sus fuentes sustituyen a las del anterior. */
  setWorld(sources: WorldSources): void;
  /** Oculta y desactiva las interacciones mientras se pilota. */
  setEnabled(enabled: boolean): void;
  /** Bloquea leer y abrir el cuaderno (teclas, botón y aviso) durante una cinemática. */
  setLocked(locked: boolean): void;
  /** Abre la lectura de una fuente sin tenerla delante (la primera nota del cuaderno al despertar). */
  readSource(id: string): void;
  /** Hay una lectura o el Registro abiertos: el ciclo y el movimiento deben esperar. */
  readonly blocking: boolean;
  /** Una grabación está sonando (para el murmullo), o null. */
  readonly listening: ListeningState | null;
  openRegistry(): void;
  /** Abre el cuaderno por la página de las tareas (solo en el prólogo). */
  openTasks(): void;
  /** Cierra la lectura abierta, si la hay (al cruzar una boca del Archivo desde su lector). */
  closeReading(): void;
  /** Un aviso breve, el mismo de "Anotado en el Registro". */
  notify(message: string): void;
  /** Herramienta de depuración (`?debug`): coloca al jugador frente a una fuente. */
  teleportTo(clueId: string): boolean;
  snapshot(): RegistrySnapshot;
  dispose(): void;
}

/** Distancia a la que se deja al jugador de una fuente al teletransportarlo (m). */
const TELEPORT_DISTANCE = 1.4;
/** Paso máximo de una grabación por fotograma (s): tras un tirón no salta frases enteras. */
const MAX_PLAYBACK_STEP = 0.1;
/** Alturas desde las que se busca el suelo junto a la fuente: baja primero, para no caer sobre un tejado. */
const GROUND_PROBES = [1.2, 3] as const;
const GROUND_PROBE_DEPTH = 40;
/** Desde dónde se puede leer al teletransportarse: los ojos a esta fracción del alcance, como mucho. */
const TELEPORT_REACH = 0.9;

export function createReadingUi(options: ReadingUiOptions): ReadingUi {
  const { camera, clues, reading, loop, overlay, player, touch, actions } = options;
  const eye = options.eye ?? camera.position;
  let current = options.sources;

  /**
   * Suelo a un paso de una fuente desde el que se alcanza a leerla (no en el tejado de su sala ni encima de un
   * mueble): prueba a los cuatro lados y desde poca altura primero. Si ninguno vale, el primer suelo que encuentre.
   */
  function groundBeside(position: Vector3): Vector3 | null {
    const up = surfaceUp(position, current.well);
    const down = up.clone().negate();
    const side = new Vector3()
      .crossVectors(up, Math.abs(up.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0))
      .normalize();
    let fallback: Vector3 | null = null;
    for (let turn = 0; turn < 4; turn++) {
      const spot = position.clone().addScaledVector(side, TELEPORT_DISTANCE);
      for (const probe of GROUND_PROBES) {
        const above = spot.clone().addScaledVector(up, probe);
        const distance = current.collision.raycast(above, down, GROUND_PROBE_DEPTH);
        if (distance === null) continue;
        const feet = above.addScaledVector(up, -distance);
        const eye = feet.clone().addScaledVector(up, EYE_HEIGHT);
        const near = eye.distanceTo(position) <= INTERACT_RANGE * TELEPORT_REACH;
        if (near && inSight(current.collision, eye, position)) return feet;
        fallback ??= feet;
      }
      side.applyAxisAngle(up, Math.PI / 2);
    }
    return fallback;
  }
  const abort = new AbortController();
  const lineOf = (id: string): string => clues.facts.get(id)?.line ?? id;

  const seen = new Set<string>();
  /** ¿Aún puede dar algo la fuente? Se calcula una vez y se invalida al aprender (no cada fotograma). */
  const givesNew = new Map<string, boolean>();
  reading.onLearn(() => {
    givesNew.clear();
  });
  const available: Interactable[] = [];
  const forward = new Vector3();
  let target: Interactable | undefined;
  let enabled = true;
  /** Una cinemática en marcha: nada de leer ni abrir el cuaderno, aunque esté habilitado. */
  let locked = false;

  const book = createBookButton(touch, () => {
    if (overlay.playing && !reading.frozen && !registryPanel.isOpen) openRegistry();
  });
  const notice = createNotice(book);
  const registryPanel = createRegistryPanel(() => {
    closeRegistry();
  }, options.reducedMotion);
  const readingPanel = createReadingPanel({
    onClose: () => {
      closeReading();
    },
    touch,
    settings: options.settings,
    reducedMotion: options.reducedMotion,
    onLetters: (pitch) => {
      if (options.settings.current.letterSound) options.onLetters?.(pitch);
    },
  });
  /** Lo que ya estaba en el cuaderno la última vez que se abrió: lo demás se escribe al abrirlo. */
  const inNotebook = new Set<string>([...reading.known, ...reading.rumors()]);
  const namedInNotebook = new Set<string>(Object.keys(options.worldNames()));
  const puzzlePanel = createPuzzlePanel(
    () => {
      closeReading();
    },
    touch,
    options.readers,
  );
  /** La grabación abierta: suena con el tiempo real aunque el ciclo esté detenido. */
  let playback: RecordingPlayback | null = null;
  let understoodShown = false;
  let lastTime: number | undefined;
  const recordingPanel = createRecordingPanel(
    () => {
      closeReading();
    },
    (speed) => {
      playback?.setSpeed(speed);
    },
    touch,
  );
  const prompt = createInteractPrompt(
    touch,
    () => {
      activate();
    },
    options.promptParent,
  );

  function canInteract(): boolean {
    return (
      overlay.playing &&
      enabled &&
      loop.director.phase === 'playing' &&
      player.state.grounded && // no se esquiva una caída abriendo una lectura en el aire
      !reading.frozen &&
      !registryPanel.isOpen
    );
  }

  function canGive(id: string): boolean {
    let value = givesNew.get(id);
    if (value === undefined) {
      const source = clues.sourceById.get(id);
      value = source !== undefined && canGiveNew(source, reading.known);
      givesNew.set(id, value);
    }
    return value;
  }

  /** Los paneles con botones y rueda necesitan el cursor: se suelta el ratón sin pausar. */
  let pointerFreed = false;
  function freePointer(): void {
    pointerFreed = true;
    overlay.releasePointer();
  }

  function closeReading(): void {
    reading.close();
    readingPanel.hide();
    recordingPanel.hide();
    puzzlePanel.hide();
    playback = null;
    if (pointerFreed) {
      pointerFreed = false;
      overlay.recapturePointer();
    }
    if (!overlay.playing) overlay.focus(); // si se cerró al pausar, el foco vuelve a la pausa
  }

  function closeRegistry(): void {
    registryPanel.close();
    overlay.setInert(false);
    if (!overlay.playing) overlay.focus();
  }

  function openReading(id: string): void {
    const opened = reading.open(id, loop.activeEventIds);
    if (!opened) return;
    seen.add(id);
    if (opened.recording) openRecording(opened, opened.recording);
    else if (opened.puzzle) {
      freePointer();
      puzzlePanel.show(opened, () => {
        puzzlePanel.showSolved(reading.understand().map(lineOf));
      });
    } else readingPanel.show(opened, opened.newFacts.map(lineOf));
  }

  function openRecording(
    opened: OpenReading,
    recording: NonNullable<OpenReading['recording']>,
  ): void {
    // Si ya se entendió en otro ciclo, se recuerda cómo sonaba bien: la rueda empieza ahí.
    const speed = recording.understoodBefore ? 1 / recording.rate : 1;
    playback = new RecordingPlayback(recording.lines, recording.rate, speed);
    understoodShown = false;
    freePointer();
    recordingPanel.show(opened, playback.speed);
    recordingPanel.update(playback.view());
    if (opened.newFacts.length > 0) {
      notice.show(
        t('Anotado en el Registro: {facts}', { facts: opened.newFacts.map(lineOf).join(' · ') }),
      );
    }
  }

  /** La grabación avanza con el tiempo real; al entenderla entera se anota lo que dice. */
  function playRecording(dt: number): void {
    if (!playback || !reading.frozen) return;
    playback.update(Math.min(dt, MAX_PLAYBACK_STEP));
    const view = playback.view();
    recordingPanel.update(view);
    if (view.understood && !understoodShown) {
      understoodShown = true;
      recordingPanel.showUnderstood(reading.understand().map(lineOf));
    }
  }

  /** El verbo que ofrece ahora una fuente en vez de su lectura, si lo hay. */
  function actionOf(id: string): string | undefined {
    return actions?.verb(id, canGive(id));
  }

  function activate(): void {
    // Con una lectura abierta, E completa la frase o pasa a la siguiente; al final, cierra.
    if (reading.frozen) {
      if (!readingPanel.isOpen || !readingPanel.advance()) closeReading();
    } else if (canInteract() && target) {
      if (actionOf(target.id) !== undefined) actions?.run(target.id);
      else openReading(target.id);
    } else if (canInteract() && actions?.ambient?.verb() !== undefined) {
      actions.ambient.run();
    }
  }

  function openRegistry(focus?: 'tasks'): void {
    if (reading.frozen) closeReading();
    if (overlay.playing) overlay.pause();
    overlay.setInert(true); // detrás del Registro no se puede reanudar con el teclado
    const names = options.worldNames();
    const rumors = reading.rumors();
    const fresh = {
      facts: new Set([...reading.known, ...rumors].filter((id) => !inNotebook.has(id))),
      worlds: new Set(Object.keys(names).filter((id) => !namedInNotebook.has(id))),
    };
    if (options.prologue) {
      const learned = [...reading.known].map((id) => ({
        id,
        line: lineOf(id),
        fresh: !inNotebook.has(id),
      }));
      const tasks = options.prologue.tasks();
      registryPanel.open((fit) => prologuePages(tasks, learned, fit), focus);
    } else {
      const view = buildRegistryView(clues, reading.known);
      const worlds = worldPages(names, clues, reading.known, reading.opened);
      registryPanel.open((fit) => notebookPages(view, worlds, fresh, fit));
    }
    for (const id of [...reading.known, ...rumors]) inNotebook.add(id);
    for (const id of Object.keys(names)) namedInNotebook.add(id);
  }

  function onKey(event: KeyboardEvent): void {
    if (locked) return; // una cinemática: ni leer ni abrir el cuaderno
    const action = keyAction(
      {
        playing: overlay.playing,
        readingOpen: reading.frozen,
        registryOpen: registryPanel.isOpen,
        canInteract: canInteract(),
        // También cuenta lo que se puede hacer sin fuente delante: dejar lo que llevas o coger algo suelto.
        hasTarget: target !== undefined || actions?.ambient?.verb() !== undefined,
        hasTasks: options.prologue !== undefined,
      },
      event,
    );
    if (action === 'interact') activate();
    else if (action === 'close-registry') closeRegistry();
    else if (action === 'close-reading') closeReading();
    else if (action === 'open-registry') {
      if (event.code === 'Tab') event.preventDefault();
      openRegistry();
    } else if (action === 'open-tasks') openRegistry('tasks');
  }
  window.addEventListener('keydown', onKey, { signal: abort.signal });

  function witnessEvents(): void {
    for (const event of current.eventSources) {
      if (!canGive(event.sourceId)) continue;
      if (!insideRadius(eye, event.position, event.radius)) continue;
      const learned = reading.witness(event.sourceId, loop.activeEventIds);
      if (learned.length > 0)
        notice.show(
          t('Anotado en el Registro: {facts}', { facts: learned.map(lineOf).join(' · ') }),
        );
    }
  }

  /** Nada se lee ni se toca a través de una pared. */
  const visible = (position: Vector3): boolean => inSight(current.collision, eye, position);

  function findTarget(): Interactable | undefined {
    available.length = 0;
    for (const item of current.interactables) {
      if (reading.isAvailable(item.id, loop.activeEventIds) && !actions?.gone(item.id)) {
        available.push(item);
      }
    }
    camera.getWorldDirection(forward);
    return canInteract() ? nearestInteractable(eye, forward, available, { visible }) : undefined;
  }

  function wantsMarker(id: string): boolean {
    if (!reading.isAvailable(id, loop.activeEventIds) || actions?.gone(id)) return false;
    return canGive(id) || !seen.has(id);
  }

  return {
    update(timeSeconds) {
      const dt = lastTime === undefined ? 0 : Math.max(0, timeSeconds - lastTime);
      lastTime = timeSeconds;
      if (!overlay.playing && reading.frozen) closeReading(); // al pausar se cierra la lectura
      playRecording(dt);
      readingPanel.update(dt);
      book.setVisible(
        overlay.playing && enabled && !locked && !reading.frozen && !registryPanel.isOpen,
      );
      if (!enabled || locked) {
        prompt.hide();
        current.markers.hide();
        target = undefined;
        return;
      }
      if (overlay.playing && loop.director.phase === 'playing' && !reading.frozen) witnessEvents();
      target = findTarget();
      const kind = target ? clues.sourceById.get(target.id)?.kind : undefined;
      const verb = target ? actionOf(target.id) : undefined;
      if (target && verb !== undefined) prompt.show(verbLabel(verb, touch));
      else if (target && kind) prompt.show(promptLabel(kind, touch));
      else {
        // Sin ninguna fuente delante, el aviso de dejar lo que llevas o de coger lo que quedó suelto.
        const ambient = target ? undefined : actions?.ambient?.verb();
        if (ambient !== undefined) prompt.show(verbLabel(ambient, touch));
        else prompt.hide();
      }
      current.markers.update(timeSeconds, eye, wantsMarker);
    },
    setWorld(sources) {
      if (sources === current) return;
      // Nada de lo abierto en el mundo anterior debe quedarse abierto (ni el tiempo congelado).
      if (reading.frozen) closeReading();
      if (registryPanel.isOpen) closeRegistry();
      notice.hide();
      current.markers.hide();
      current = sources;
      target = undefined;
      prompt.hide();
    },
    readSource(id) {
      if (!reading.frozen && !registryPanel.isOpen) openReading(id);
    },
    setLocked(value) {
      locked = value;
      if (locked && registryPanel.isOpen) closeRegistry();
      if (locked && reading.frozen) closeReading();
    },
    setEnabled(value) {
      enabled = value;
      if (!enabled) {
        target = undefined;
        prompt.hide();
        current.markers.hide();
      }
    },
    openRegistry: () => {
      openRegistry();
    },
    openTasks: () => {
      if (options.prologue) openRegistry('tasks');
    },
    closeReading() {
      if (reading.frozen) closeReading();
    },
    notify(message) {
      notice.show(message);
    },
    get blocking() {
      return reading.frozen || registryPanel.isOpen;
    },
    get listening() {
      return playback && reading.frozen
        ? { factor: playback.factor, speaking: playback.speaking }
        : null;
    },
    teleportTo(clueId) {
      const item = current.interactables.find((i) => i.id === clueId);
      if (!item) return false;
      const feet = groundBeside(item.position);
      if (!feet) throw new WorldDataError(`No hay suelo junto a ${clueId}`);
      const up = surfaceUp(item.position, current.well);
      const toItem = item.position.clone().sub(feet);
      player.moveTo(feet, lookAlong(up, toItem));
      // Y la mira: una fuente baja (un diario en un estante) queda si no fuera del cono de mirada.
      const rise = toItem.dot(up) - EYE_HEIGHT;
      const across = toItem.addScaledVector(up, -toItem.dot(up)).length();
      player.look(0, Math.atan2(rise, across));
      return true;
    },
    snapshot() {
      return {
        facts: [...reading.known],
        conclusions: [...reading.conclusions()],
        rumors: reading.rumors(),
        reading: reading.current?.source.id ?? null,
        registryOpen: registryPanel.isOpen,
        recording: playback
          ? { speed: playback.speed, clarity: playback.clarity, understood: playback.understood }
          : null,
      };
    },
    dispose() {
      abort.abort();
      notice.dispose();
      book.dispose();
      registryPanel.dispose();
      readingPanel.dispose();
      recordingPanel.dispose();
      puzzlePanel.dispose();
      prompt.dispose();
    },
  };
}
