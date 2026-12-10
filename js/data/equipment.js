// Catálogo de equipo y máquinas (DATA_SPEC §1).
// Cada máquina tiene foto del catálogo: img/machines/<id>.jpg (4:3).

export const EQUIP = [
  { id: 'machine', name: 'Máquinas', icon: 'machine' },
  { id: 'cable', name: 'Polea', icon: 'cable' },
  { id: 'barbell', name: 'Barra', icon: 'barbell' },
  { id: 'dumbbell', name: 'Mancuernas', icon: 'dumbbell' },
  { id: 'bodyweight', name: 'Peso corporal', icon: 'body' },
  { id: 'kettlebell', name: 'Pesa rusa', icon: 'kettlebell' },
  { id: 'ezbar', name: 'Barra Z', icon: 'ezbar' },
  { id: 'band', name: 'Banda', icon: 'band' },
  { id: 'medball', name: 'Balón medicinal', icon: 'ball' },
  { id: 'fitball', name: 'Fitball', icon: 'fitball' },
  { id: 'foam', name: 'Rodillo', icon: 'foam' },
  { id: 'cardio', name: 'Cardio', icon: 'cardio' },
  { id: 'other', name: 'Otro', icon: 'other' },
];

const M = (id, name, equip, alias, settings) => ({ id, name, equip, alias, settings, photo: 'img/machines/' + id + '.jpg' });

export const MACHINES = [
  M('leg-press', 'Prensa', 'machine', 'Prensa 45°', ['Asiento', 'Pies']),
  M('hack-squat', 'Hack', 'machine', 'Sentadilla hack', ['Hombreras']),
  M('smith', 'Smith', 'machine', 'Barra guiada', ['Ganchos']),
  M('leg-extension', 'Extensión de pierna', 'machine', 'Cuádriceps sentado', ['Respaldo', 'Rodillo']),
  M('leg-curl', 'Curl femoral', 'machine', 'Acostado / sentado', ['Respaldo', 'Rodillo']),
  M('hip-abductor', 'Abductores', 'machine', 'Abrir piernas', ['Apertura']),
  M('hip-adductor', 'Aductores', 'machine', 'Cerrar piernas', ['Apertura']),
  M('calf-machine', 'Pantorrilla', 'machine', 'Elevación de talón', ['Altura']),
  M('chest-press', 'Press de pecho', 'machine', 'Pecho sentado', ['Asiento']),
  M('pec-deck', 'Pec deck', 'machine', 'Mariposa / aperturas', ['Asiento']),
  M('shoulder-press-machine', 'Press de hombro', 'machine', 'Hombro sentado', ['Asiento']),
  M('lat-pulldown', 'Jalón', 'cable', 'Polea alta', ['Rodillos']),
  M('cable-row', 'Remo en polea', 'cable', 'Polea baja', ['Pies']),
  M('cable-tower', 'Torre de poleas', 'cable', 'Crossover', ['Altura']),
  M('assisted-pullup', 'Dominada asistida', 'machine', 'Máquina con contrapeso', ['Contrapeso']),
  M('tbar-row', 'Remo T', 'machine', 'Barra T', []),
  M('leverage-row', 'Remo en máquina', 'machine', 'Remo sentado', ['Asiento']),
  M('preacher', 'Banco Scott', 'other', 'Curl predicador', ['Asiento']),
  M('ab-machine', 'Abdominal en máquina', 'machine', 'Crunch sentado', ['Asiento']),
  M('back-extension', 'Hiperextensiones', 'other', 'Banco romano', ['Altura']),
  M('pullup-bar', 'Barra de dominadas', 'bodyweight', 'Barra alta', []),
  M('dip-station', 'Paralelas', 'bodyweight', 'Fondos', []),
  M('bench', 'Banco', 'barbell', 'Plano / inclinado', ['Inclinación']),
  M('squat-rack', 'Rack', 'barbell', 'Jaula', ['Ganchos', 'Seguros']),
  M('treadmill', 'Caminadora', 'cardio', 'Banda para correr', []),
  M('bike', 'Bicicleta', 'cardio', 'Spinning / fija', ['Asiento']),
  M('elliptical', 'Elíptica', 'cardio', '', []),
  M('rower', 'Remadora', 'cardio', 'Remo de cardio', []),
  M('stair', 'Escaladora', 'cardio', 'Escaleras', []),
  // Añadidas desde wger / Wikimedia Commons (licencias libres)
  M('pendulum-squat', 'Sentadilla péndulo', 'machine', 'Péndulo', ['Hombreras']),
  M('biceps-curl-machine', 'Curl en máquina', 'machine', 'Bíceps sentado', ['Asiento']),
  M('ghd', 'Glúteo-femoral', 'other', 'GHD', ['Rodillo']),
  M('captains-chair', 'Silla romana', 'bodyweight', 'Elevación de piernas', []),
  M('trx', 'TRX', 'bodyweight', 'Suspensión', ['Largo']),
  M('plyo-box', 'Cajón', 'other', 'Saltos / step-up', ['Altura']),
  M('sled', 'Trineo', 'other', 'Empujar / jalar', []),
  M('battle-ropes', 'Cuerdas de batalla', 'other', 'Cuerdas', []),
  M('air-bike', 'Bicicleta de aire', 'cardio', 'Air bike', ['Asiento']),
];

export const equipById = (id) => EQUIP.find((e) => e.id === id) || null;
export const machineById = (id) => MACHINES.find((m) => m.id === id) || null;

/**
 * true si el equipo del ejercicio está en gym.equip y, si requiere una máquina
 * concreta, esa máquina está en gym.machines.
 * `state` puede ser el estado completo ({gym}), un objeto {gym} o el propio gym ({equip, machines}).
 */
export function isAvailable(exercise, state) {
  const gym = (state && state.gym) || (state && (state.equip || state.machines) ? state : null);
  if (!gym) return true;
  if (gym.equip && !gym.equip.includes(exercise.equip)) return false;
  if (exercise.machine && gym.machines && !gym.machines.includes(exercise.machine)) return false;
  return true;
}
