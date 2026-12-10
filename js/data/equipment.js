export const EQUIP = [
  { id: 'machine', name: 'Máquinas', icon: 'machine' },
  { id: 'cable', name: 'Polea', icon: 'cable' },
  { id: 'barbell', name: 'Barra', icon: 'barbell' },
  { id: 'dumbbell', name: 'Mancuernas', icon: 'dumbbell' },
  { id: 'bodyweight', name: 'Peso corporal', icon: 'body' },
  { id: 'band', name: 'Banda', icon: 'band' },
];

export const MACHINES = [
  { id: 'leg-press', name: 'Prensa', equip: 'machine', settings: ['Asiento', 'Pies'] },
  { id: 'leg-extension', name: 'Extensión de pierna', equip: 'machine', settings: ['Respaldo', 'Rodillo'] },
  { id: 'leg-curl', name: 'Curl femoral', equip: 'machine', settings: ['Respaldo', 'Rodillo'] },
  { id: 'chest-press', name: 'Press de pecho', equip: 'machine', settings: ['Asiento'] },
  { id: 'lat-pulldown', name: 'Jalón', equip: 'cable', settings: ['Rodillos'] },
  { id: 'cable-row', name: 'Remo en polea', equip: 'cable', settings: ['Pies'] },
  { id: 'cable-tower', name: 'Torre de polea', equip: 'cable', settings: ['Altura'] },
  { id: 'squat-rack', name: 'Rack', equip: 'barbell', settings: ['Ganchos', 'Seguros'] },
  { id: 'bench', name: 'Banco', equip: 'barbell', settings: ['Ganchos'] },
  { id: 'pullup-bar', name: 'Barra de dominadas', equip: 'band', settings: [] },
];

export function isAvailable(exercise, profile) {
  const gym = (profile && profile.gym) || (profile && profile.equip ? profile : null);
  if (!gym) return true;
  if (gym.equip && !gym.equip.includes(exercise.equip)) return false;
  if (exercise.machine && gym.machines && !gym.machines.includes(exercise.machine)) return false;
  return true;
}
