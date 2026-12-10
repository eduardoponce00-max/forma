// Forma - guías "Paso a paso" (ver GUIDE_SPEC.md, sección 2).
// Ángulos = valores objetivo de un entrenador (rangos conservadores), no medidos.
// frame: 'A' = img[0], 'B' = img[1], 'move' = animación A<->B.

const mk = (type, o) => ({ type, ...o });
const angle = (a, v, b, label) => mk('angle', { a, v, b, label });
const incline = (from, to, ref, label) => mk('incline', { from, to, ref, label });
const path = (at, label) => mk('path', { at, label });
const marker = (at, label) => mk('marker', { at, label });
const line = (a, b, label) => mk('line', { a, b, label });
const align = (a, b, ref, label) => mk('align', { a, b, ref, label });

const S = (t, frame, kind, show, voice) => {
  const s = { t, frame, kind, show };
  if (voice) s.voice = voice;
  return s;
};

export const GUIDES = {
  'leg-press': { steps: [
    S('Espalda y cadera pegadas', 'A', 'do', [line('shoulder', 'hip', 'Espalda pegada'), marker('hip', 'Cadera pegada')],
      'Pega la espalda y la cadera al respaldo, pies al ancho de hombros.'),
    S('Inicio: rodilla ≈ 160°', 'A', 'do', [angle('hip', 'knee', 'ankle', '≈160°')],
      'Empieza con las piernas casi estiradas, rodillas sin bloquear.'),
    S('Final: rodilla ≈ 90°', 'B', 'do', [angle('hip', 'knee', 'ankle', '80–90°')],
      'Baja hasta que la rodilla forme unos 90 grados.'),
    S('Rodillas siguen a los pies', 'B', 'do', [align('knee', 'ankle', 'vertical', 'Rodilla sobre pie')]),
    S('Empuja con toda la planta', 'move', 'do', [path('ankle', 'Pies empujan')]),
    S('No bloquees las rodillas', 'A', 'avoid', [angle('hip', 'knee', 'ankle', 'Nunca 180°'), marker('knee', 'Rodilla suave')],
      'No estires las rodillas por completo arriba.')
  ] },

  'leg-extension': { steps: [
    S('Espalda pegada al respaldo', 'A', 'do', [line('shoulder', 'hip', 'Espalda pegada')]),
    S('Rodillo sobre los tobillos', 'A', 'do', [marker('ankle', 'Rodillo aquí'), marker('knee', 'Rodilla en eje')]),
    S('Inicio: rodilla ≈ 90°', 'A', 'do', [angle('hip', 'knee', 'ankle', '≈90°')]),
    S('Final: rodilla ≈ 170°', 'B', 'do', [angle('hip', 'knee', 'ankle', '≈170°')],
      'Estira casi por completo y aprieta el cuádriceps un segundo.'),
    S('Estira y baja lento', 'move', 'do', [path('ankle', 'Tobillo sube')]),
    S('No lances el peso', 'B', 'avoid', [marker('hip', 'Cadera pegada')],
      'No lances el peso ni despegues la cadera del asiento.')
  ] },

  'leg-curl': { steps: [
    S('Espalda pegada, cadera abajo', 'A', 'do', [line('shoulder', 'hip', 'Espalda pegada')]),
    S('Soporte sobre los tobillos', 'A', 'do', [marker('ankle', 'Rodillo aquí'), marker('knee', 'Rodilla en eje')]),
    S('Inicio: rodilla ≈ 170°', 'A', 'do', [angle('hip', 'knee', 'ankle', '≈170°')]),
    S('Final: rodilla ≈ 80–90°', 'B', 'do', [angle('hip', 'knee', 'ankle', '80–90°')]),
    S('Jala los talones abajo', 'move', 'do', [path('ankle', 'Talones abajo y atrás')]),
    S('No levantes la cadera', 'B', 'avoid', [marker('hip', 'Cadera pegada')],
      'No levantes la cadera ni des tirones.')
  ] },

  'chest-press': { steps: [
    S('Asiento: manijas a nivel pecho', 'A', 'do', [marker('wrist', 'Manija a pecho'), marker('shoulder', 'Hombro')]),
    S('Espalda pegada, hombros atrás', 'A', 'do', [line('shoulder', 'hip', 'Espalda pegada')]),
    S('Inicio: codo ≈ 90°', 'A', 'do', [angle('shoulder', 'elbow', 'wrist', '≈90°')],
      'Empieza con los codos doblados unos 90 grados, codos a 45 grados del torso.'),
    S('Final: codo ≈ 160°', 'B', 'do', [angle('shoulder', 'elbow', 'wrist', '≈160°')],
      'Extiende casi por completo sin bloquear los codos.'),
    S('Empuja al frente', 'move', 'do', [path('wrist', 'Muñecas al frente')]),
    S('No encojas los hombros', 'B', 'avoid', [marker('shoulder', 'Hombro abajo')])
  ] },

  'lat-pulldown': { steps: [
    S('Rodillos firmes sobre muslos', 'A', 'do', [marker('knee', 'Rodillo aquí')]),
    S('Agarre más ancho que hombros', 'A', 'do', [align('wrist', 'elbow', 'vertical', 'Muñeca sobre codo')],
      'Agarra la barra más ancho que los hombros, antebrazos casi verticales.'),
    S('Inicio: brazos casi rectos', 'A', 'do', [angle('shoulder', 'elbow', 'wrist', '≈160–170°')]),
    S('Final: codo ≈ 70–80°', 'B', 'do', [angle('shoulder', 'elbow', 'wrist', '70–80°'), incline('hip', 'shoulder', 'vertical', '≈15° atrás')],
      'Barra a la altura de la barbilla o clavícula, torso con leve inclinación.'),
    S('Codos abajo y atrás', 'move', 'do', [path('wrist', 'Codos a caderas')]),
    S('No jales tras la nuca', 'B', 'avoid', [marker('nose', 'Barra al frente')],
      'Nunca jales la barra detrás de la nuca.')
  ] },

  'cable-row': { steps: [
    S('Rodillas flexionadas ≈ 20°', 'A', 'do', [angle('hip', 'knee', 'ankle', '≈150–160°')],
      'Pies firmes en la plataforma, rodillas ligeramente flexionadas.'),
    S('Espalda recta, pecho arriba', 'A', 'do', [incline('hip', 'shoulder', 'vertical', '≈10° adelante'), line('hip', 'shoulder', 'Espalda recta')]),
    S('Inicio: brazos estirados', 'A', 'do', [angle('shoulder', 'elbow', 'wrist', '≈160°')]),
    S('Final: codo ≈ 90°', 'B', 'do', [angle('shoulder', 'elbow', 'wrist', '80–90°'), align('elbow', 'wrist', 'horizontal', 'Antebrazo recto')],
      'Termina con los codos atrás, pegados al torso, y el agarre en el ombligo.'),
    S('Jala al ombligo', 'move', 'do', [path('wrist', 'Codos atrás')]),
    S('No encorves la espalda', 'A', 'avoid', [line('hip', 'shoulder', 'Espalda recta')])
  ] },

  'triceps-pushdown': { steps: [
    S('Codos pegados a costillas', 'A', 'do', [align('shoulder', 'elbow', 'vertical', 'Codo bajo hombro'), marker('elbow', 'Codo fijo')],
      'Pega los codos a las costillas y no los muevas durante todo el ejercicio.'),
    S('Torso erguido, leve inclinación', 'A', 'do', [incline('hip', 'shoulder', 'vertical', '≤10°')]),
    S('Inicio: codo ≈ 90°', 'A', 'do', [angle('shoulder', 'elbow', 'wrist', '≈90°')]),
    S('Final: brazo casi recto', 'B', 'do', [angle('shoulder', 'elbow', 'wrist', '≈170°')],
      'Estira abajo y abre la cuerda sin bloquear los codos.'),
    S('Empuja la cuerda abajo', 'move', 'do', [path('wrist', 'Muñecas abajo')]),
    S('No despegues los codos', 'B', 'avoid', [marker('elbow', 'Codo pegado')])
  ] },

  'back-squat': { steps: [
    S('Barra sobre el trapecio', 'A', 'do', [marker('shoulder', 'Barra aquí')],
      'Coloca la barra sobre el trapecio, no sobre el cuello.'),
    S('Pies al ancho de hombros', 'A', 'do', [marker('ankle', 'Puntas ≈ 15° afuera')]),
    S('Final: espalda ≈ 45°', 'B', 'do', [incline('hip', 'shoulder', 'vertical', '≈45°')],
      'Abajo, el torso queda inclinado unos 45 grados, pecho arriba.'),
    S('Final: rodilla 80–90°', 'B', 'do', [angle('hip', 'knee', 'ankle', '80–90°')],
      'Baja hasta muslos paralelos o un poco más.'),
    S('Cadera atrás y abajo', 'move', 'do', [path('hip', 'Cadera atrás y abajo')]),
    S('No redondees la espalda', 'B', 'avoid', [line('hip', 'shoulder', 'Espalda recta')])
  ] },

  'bench-press': { steps: [
    S('Ojos bajo la barra', 'A', 'do', [marker('nose', 'Ojos bajo barra'), marker('wrist', 'Agarre')],
      'Acuéstate con los ojos bajo la barra y agarre un poco más ancho que los hombros.'),
    S('Pies firmes, omóplatos juntos', 'A', 'do', [marker('shoulder', 'Hombros atrás'), marker('ankle', 'Pies firmes')]),
    S('Inicio: codo ≈ 170°', 'A', 'do', [angle('shoulder', 'elbow', 'wrist', '≈170°'), align('wrist', 'shoulder', 'vertical', 'Muñeca sobre hombro')]),
    S('Final: codo ≈ 80–90°', 'B', 'do', [angle('shoulder', 'elbow', 'wrist', '80–90°'), align('elbow', 'wrist', 'vertical', 'Antebrazo vertical')],
      'Baja la barra al pecho con el antebrazo vertical y codos a 45 grados del torso.'),
    S('Baja y empuja arriba', 'move', 'do', [path('wrist', 'Barra al pecho')]),
    S('No rebotes en el pecho', 'B', 'avoid', [marker('hip', 'Cadera pegada')],
      'No rebotes la barra ni despegues la cadera del banco.')
  ] },

  'romanian-deadlift': { steps: [
    S('Pies al ancho de cadera', 'A', 'do', [marker('ankle', 'Pies a la cadera'), marker('wrist', 'Barra en muslos')],
      'Pies al ancho de cadera y la barra pegada a los muslos.'),
    S('Inicio: rodillas ≈ 160–170°', 'A', 'do', [angle('hip', 'knee', 'ankle', '≈165°')]),
    S('Final: torso ≈ 45°', 'B', 'do', [incline('hip', 'shoulder', 'vertical', '≈45–60°')],
      'Baja hasta sentir el estiramiento atrás del muslo, torso entre 45 y 60 grados.'),
    S('Rodillas ≈ 150–160°', 'B', 'do', [angle('hip', 'knee', 'ankle', '≈150–160°')]),
    S('Cadera hacia atrás', 'move', 'do', [path('hip', 'Cadera atrás')]),
    S('No redondees la espalda', 'B', 'avoid', [line('hip', 'shoulder', 'Espalda recta')],
      'Nunca redondees la espalda; si pasa, baja menos.')
  ] },

  'barbell-row': { steps: [
    S('Torso inclinado ≈ 45°', 'A', 'do', [incline('hip', 'shoulder', 'horizontal', '≈45°')],
      'Inclina el torso unos 45 grados con la espalda recta.'),
    S('Rodillas ≈ 150–160°', 'A', 'do', [angle('hip', 'knee', 'ankle', '≈150–160°')]),
    S('Inicio: brazos estirados', 'A', 'do', [angle('shoulder', 'elbow', 'wrist', '≈170°'), align('wrist', 'shoulder', 'vertical', 'Barra bajo hombros')]),
    S('Final: codo ≈ 80–90°', 'B', 'do', [angle('shoulder', 'elbow', 'wrist', '80–90°')],
      'Sube la barra al abdomen con los codos atrás y pegados al cuerpo.'),
    S('Codos arriba y atrás', 'move', 'do', [path('wrist', 'Barra al abdomen')]),
    S('No redondees la espalda', 'A', 'avoid', [line('hip', 'shoulder', 'Espalda recta')])
  ] },

  'db-shoulder-press': { steps: [
    S('Respaldo recto, pies firmes', 'A', 'do', [line('shoulder', 'hip', 'Espalda pegada')]),
    S('Mancuernas a la altura de orejas', 'A', 'do', [marker('wrist', 'Mancuerna'), marker('ear', 'Oreja')]),
    S('Inicio: codo ≈ 90°', 'A', 'do', [angle('shoulder', 'elbow', 'wrist', '≈90°'), align('elbow', 'wrist', 'vertical', 'Antebrazo vertical')],
      'Antebrazos verticales y codos a unos 90 grados.'),
    S('Final: codo ≈ 165–170°', 'B', 'do', [angle('shoulder', 'elbow', 'wrist', '≈165°')],
      'Arriba, brazos casi estirados sin bloquear los codos.'),
    S('Empuja hacia arriba', 'move', 'do', [path('wrist', 'Muñecas arriba')]),
    S('No arquees la espalda', 'B', 'avoid', [line('shoulder', 'hip', 'Espalda neutra')])
  ] },

  'db-curl': { steps: [
    S('Codos pegados a costillas', 'A', 'do', [align('shoulder', 'elbow', 'vertical', 'Codo bajo hombro'), marker('elbow', 'Codo fijo')],
      'Codos pegados a las costillas, y que no se muevan.'),
    S('De pie, cuerpo recto', 'A', 'do', [line('hip', 'shoulder', 'Torso recto')]),
    S('Inicio: brazo ≈ 170°', 'A', 'do', [angle('shoulder', 'elbow', 'wrist', '≈170°')]),
    S('Final: codo ≈ 40–50°', 'B', 'do', [angle('shoulder', 'elbow', 'wrist', '40–50°')],
      'Sube hasta que el codo forme unos 45 grados, sin subir los hombros.'),
    S('Sube sin balancear', 'move', 'do', [path('wrist', 'Muñeca arriba')]),
    S('No balancees el cuerpo', 'B', 'avoid', [marker('elbow', 'Codo quieto')])
  ] },

  'lateral-raise': { steps: [
    S('Rodillas suaves, torso recto', 'A', 'do', [line('hip', 'shoulder', 'Torso recto')]),
    S('Codos ligeramente doblados', 'A', 'do', [angle('shoulder', 'elbow', 'wrist', '≈160°')]),
    S('Inicio: brazos junto al cuerpo', 'A', 'do', [angle('hip', 'shoulder', 'elbow', '≈10°')]),
    S('Final: brazos ≈ 80–90°', 'B', 'do', [angle('hip', 'shoulder', 'elbow', '80–90°')],
      'Sube hasta la altura de los hombros, no más arriba.'),
    S('Codos guían, sube a los lados', 'move', 'do', [path('wrist', 'Brazos a los lados')]),
    S('No encojas los hombros', 'B', 'avoid', [marker('shoulder', 'Hombros abajo'), marker('ear', 'Lejos de orejas')])
  ] },

  'db-lunge': { steps: [
    S('Paso largo, torso erguido', 'A', 'do', [incline('hip', 'shoulder', 'vertical', '≈0–10°')],
      'Da un paso largo con el torso erguido y las mancuernas a los lados.'),
    S('Pies a la cadera, no en línea', 'A', 'do', [marker('ankle', 'Pies separados')]),
    S('Final: rodilla delantera 90°', 'B', 'do', [angle('hip', 'knee', 'ankle', '≈90°')],
      'Baja hasta que la rodilla delantera forme unos 90 grados.'),
    S('Rodilla sobre el tobillo', 'B', 'do', [align('knee', 'ankle', 'vertical', 'Rodilla sobre tobillo')]),
    S('Baja recto, sube con talón', 'move', 'do', [path('knee', 'Rodilla baja recto')]),
    S('No inclines el torso', 'B', 'avoid', [incline('hip', 'shoulder', 'vertical', '≤15°')])
  ] },

  'bodyweight-squat': { steps: [
    S('Pies al ancho de hombros', 'A', 'do', [marker('ankle', 'Puntas ≈ 15° afuera')]),
    S('Inicio: de pie, pecho arriba', 'A', 'do', [line('hip', 'shoulder', 'Espalda recta')]),
    S('Final: espalda ≈ 45°', 'B', 'do', [incline('hip', 'shoulder', 'vertical', '≈45°')],
      'Abajo, el torso se inclina unos 45 grados con el pecho arriba.'),
    S('Final: rodilla 80–90°', 'B', 'do', [angle('hip', 'knee', 'ankle', '80–90°')]),
    S('Cadera atrás y abajo', 'move', 'do', [path('hip', 'Cadera atrás y abajo')]),
    S('No levantes los talones', 'B', 'avoid', [marker('heel', 'Talón pegado')])
  ] },

  'pushup': { steps: [
    S('Manos bajo los hombros', 'A', 'do', [align('wrist', 'shoulder', 'vertical', 'Muñeca bajo hombro')]),
    S('Cuerpo recto cabeza a talones', 'A', 'do', [line('shoulder', 'ankle', 'Línea recta'), marker('hip', 'Cadera arriba')],
      'Cuerpo recto como tabla: hombros, cadera y tobillos alineados.'),
    S('Inicio: codo ≈ 170°', 'A', 'do', [angle('shoulder', 'elbow', 'wrist', '≈170°')]),
    S('Final: codo ≈ 90°', 'B', 'do', [angle('shoulder', 'elbow', 'wrist', '80–90°')],
      'Baja el pecho casi al piso con los codos a 45 grados del torso.'),
    S('Baja el pecho al piso', 'move', 'do', [path('shoulder', 'Pecho abajo')]),
    S('No hundas la cadera', 'B', 'avoid', [marker('hip', 'Cadera en línea'), line('shoulder', 'ankle', 'Línea recta')])
  ] },

  'plank': { steps: [
    S('Codos bajo los hombros', 'A', 'do', [align('elbow', 'shoulder', 'vertical', 'Codo bajo hombro')]),
    S('Antebrazo ≈ 90° con brazo', 'A', 'do', [angle('shoulder', 'elbow', 'wrist', '≈90°')]),
    S('Hombro, cadera y tobillo rectos', 'A', 'do', [line('shoulder', 'ankle', 'Línea recta'), angle('shoulder', 'hip', 'ankle', '≈180°')],
      'Mantén hombros, cadera y tobillos en una sola línea recta.'),
    S('Cuello neutro, mira al piso', 'A', 'do', [line('ear', 'shoulder', 'Cuello alineado')]),
    S('No hundas la cadera', 'A', 'avoid', [marker('hip', 'Cadera en línea')],
      'No hundas ni subas la cadera; aprieta abdomen y glúteos.')
  ] },

  'glute-bridge': { steps: [
    S('Rodillas dobladas, pies planos', 'A', 'do', [angle('hip', 'knee', 'ankle', '≈90°')],
      'Boca arriba, rodillas dobladas unos 90 grados y pies planos.'),
    S('Talones cerca de glúteos', 'A', 'do', [marker('heel', 'Talón empuja')]),
    S('Inicio: cadera en el piso', 'A', 'do', [marker('hip', 'Cadera abajo')]),
    S('Final: línea hombro-rodilla', 'B', 'do', [angle('shoulder', 'hip', 'knee', '≈170–180°')],
      'Sube hasta formar una línea recta de hombros a rodillas y aprieta los glúteos.'),
    S('Empuja con los talones', 'move', 'do', [path('hip', 'Cadera arriba')]),
    S('No arquees la espalda baja', 'B', 'avoid', [line('shoulder', 'knee', 'Línea, no arco')],
      'No subas más allá de la línea recta ni arquees la espalda baja.')
  ] },

  'assisted-pullup': { steps: [
    S('Agarre más ancho que hombros', 'A', 'do', [marker('wrist', 'Agarre ancho')],
      'Agarra la barra más ancho que los hombros, rodilla dentro de la banda.'),
    S('Inicio: brazos extendidos', 'A', 'do', [angle('shoulder', 'elbow', 'wrist', '≈170°')]),
    S('Hombros abajo, lejos de orejas', 'A', 'do', [marker('shoulder', 'Hombros abajo')]),
    S('Final: codo ≈ 40–60°', 'B', 'do', [angle('shoulder', 'elbow', 'wrist', '40–60°')],
      'Sube hasta que la barbilla pase la barra, codos hacia abajo.'),
    S('Codos abajo y atrás', 'move', 'do', [path('shoulder', 'Cuerpo sube')]),
    S('No bajes de golpe', 'B', 'avoid', [marker('elbow', 'Baja en 3 s')],
      'Baja lento en unos 3 segundos hasta extender los brazos.')
  ] }
};
