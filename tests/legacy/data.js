/* Hub de citas · Datos de ejemplo (ficticios).
 * Todo vive en memoria: recargar la página reinicia la demostración. Sin localStorage. */
(function () {
  const H = (window.Hub = window.Hub || {});

  /* ---------- Fechas ---------- */
  const limaToday = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date());

  function addDays(date, n) {
    const d = new Date(date + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  const dow = (date) => new Date(date + 'T12:00:00Z').getUTCDay();
  const diffDays = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000);
  function nextWorkday(date, n) {
    let d = date, c = 0;
    while (c < n) { d = addDays(d, 1); if (dow(d) !== 0) c++; }
    return d;
  }

  /* Lunes a viernes 08:00–18:00, sábado 08:00–14:00, domingo sin visitas. */
  const SLOTS = ['08:00–10:00', '10:00–12:00', '12:00–14:00', '14:00–16:00', '16:00–18:00'];
  function slotsFor(date) {
    const w = dow(date);
    if (w === 0) return [];
    if (w === 6) return SLOTS.slice(0, 3);
    return SLOTS.slice();
  }
  function slotWindow(slot) {
    const toMin = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
    const [a, b] = slot.split('–');
    return [toMin(a), toMin(b)];
  }

  // Día de la demostración: hoy en Lima (si es domingo, el lunes siguiente).
  let today = limaToday;
  if (dow(today) === 0) today = addDays(today, 1);

  const STATUSES = ['Pendiente de contacto', 'Franja ofrecida', 'Confirmada', 'Recordada', 'En camino',
    'Realizada', 'Reprogramada', 'Cancelada', 'Cliente ausente'];
  const ZONES = ['Ancón', 'Santa Rosa', 'Puente Piedra', 'Carabayllo', 'Comas', 'Los Olivos', 'Independencia', 'San Martín de Porres', 'San Juan de Lurigancho', 'Rímac', 'Cercado de Lima', 'Breña', 'Jesús María', 'Pueblo Libre', 'Magdalena del Mar', 'San Miguel', 'Callao', 'Bellavista', 'Carmen de la Legua', 'La Perla', 'La Punta', 'Ventanilla', 'Mi Perú'];
  const CONTRACTORS = { A: 'Contratista A', B: 'Contratista B' };
  const CREWS = ['1', '2', '3'];
  const CREW_SLOT_CAPACITY = 2; // visitas por cuadrilla y franja
  const CREW_DAY_CAPACITY = 5; // visitas por cuadrilla y día
  const SUPPORT_KM = 5; // una cuadrilla vecina apoya si su zona está a 5 km o menos de la visita
  const SUPPORT_DETOUR = 20; // y si el desvío que le causa no supera 20 minutos
  /* Zona de trabajo de cada cuadrilla (centro del sector que atiende). */
  const CREW_ZONES = {
    A: { 1: { name: 'Los Olivos · San Martín de Porres', center: [-11.9950, -77.0750] }, 2: { name: 'Comas · Puente Piedra · Carabayllo', center: [-11.9350, -77.0550] }, 3: { name: 'San Juan de Lurigancho · Rímac', center: [-12.0000, -77.0050] } },
    B: { 1: { name: 'Cercado de Lima · Breña', center: [-12.0550, -77.0450] }, 2: { name: 'Pueblo Libre · San Miguel · Jesús María', center: [-12.0800, -77.0750] }, 3: { name: 'Callao · Ventanilla', center: [-12.0500, -77.1200] } }
  };

  /* ---------- Red vial real (OpenStreetMap) ----------
   * js/geo-data.js contiene las intersecciones y tramos reales de los 23 distritos de cobertura
   * (generado con tools/build_graph.py). Aquí se decodifica a un grafo dirigido. */
  const GEO = window.HubGeo;
  const B0 = GEO.base;
  const ZONE_NAMES = ZONES;
  const nodes = [];
  for (let i = 0; i < GEO.nodes.length / 2; i++) {
    nodes.push({ lat: B0[0] + GEO.nodes[2 * i] / 1e5, lng: B0[1] + GEO.nodes[2 * i + 1] / 1e5, zone: ZONE_NAMES[GEO.zones[i]] || null });
  }
  const decode = (arr) => { const out = []; for (let i = 0; i < arr.length; i += 2) out.push([B0[0] + arr[i] / 1e5, B0[1] + arr[i + 1] / 1e5]); return out; };
  /* Tipos de vía (clase OSM) */
  const CLASSES = [
    { label: 'Vía expresa', speed: 50, sens: 1.6 },
    { label: 'Avenida principal', speed: 40, sens: 1.5 },
    { label: 'Avenida secundaria', speed: 33, sens: 1.1 },
    { label: 'Vía local', speed: 28, sens: 0.7 },
    { label: 'Calle residencial', speed: 20, sens: 0.3 }
  ];
  /* Eventos que alteran el tráfico (se activan en la vista de rutas). */
  const INCIDENTS = [
    { id: 'obra', label: 'Obra en Av. Túpac Amaru', factor: 2.6, match: /^Avenida Túpac Amaru$/ },
    { id: 'feria', label: 'Congestión en Av. Universitaria', factor: 2.0, match: /^Avenida Universitaria$/ },
    { id: 'accidente', label: 'Accidente en la Panamericana Norte', factor: 3.0, match: /Panamericana Norte/ }
  ];
  const edges = GEO.edges.map((e, i) => {
    const name = GEO.names[e[3]];
    return { a: e[0], b: e[1], cls: e[2], name, m: e[4], oneway: e[5], geom: decode(e[6]),
      v: 0.9 + ((i * 37) % 25) / 100, inc: INCIDENTS.filter((x) => x.match.test(name)).map((x) => x.id) };
  });
  const adj = nodes.map(() => []);
  edges.forEach((e, i) => {
    adj[e.a].push({ to: e.b, e: i, rev: false });
    if (!e.oneway) adj[e.b].push({ to: e.a, e: i, rev: true });
  });
  /* Ubica una coordenada en la intersección más cercana de la red. */
  function snap(lat, lng) {
    let best = 0, bd = Infinity;
    const k = Math.cos(lat * Math.PI / 180);
    for (let i = 0; i < nodes.length; i++) {
      if (!adj[i].length) continue;
      const d = (nodes[i].lat - lat) ** 2 + ((nodes[i].lng - lng) * k) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  const PLACES = {
    baseA: { label: 'Base Contratista A', address: 'Av. Carlos Alberto Izaguirre', zone: 'Los Olivos', pt: [-11.99106, -77.07150] },
    baseB: { label: 'Base Contratista B', address: 'Av. Comandante Pérez Salmón', zone: 'Callao', pt: [-12.05344, -77.11284] },
    sedeAte: { label: 'Sede Pluz San Miguel', address: 'Av. de La Marina', zone: 'San Miguel', pt: [-12.07780, -77.08297] },
    almacen: { label: 'Almacén Independencia', address: 'Av. Túpac Amaru', zone: 'Independencia', pt: [-11.99340, -77.05449] }
  };
  Object.values(PLACES).forEach((p) => { p.node = snap(p.pt[0], p.pt[1]); });

  /* Direcciones de ejemplo (calles reales, numeración ficticia) para el agendamiento rápido. */
  const ADDRESS_BOOK = {
    'Ancón': [['Calle Trujillo 754', -11.73194, -77.13753], ['Av. Marañon 1148', -11.73108, -77.14455]],
    'Santa Rosa': [['Av. Principal 1910', -11.79527, -77.16740], ['Av. Playa Hondeable 1932', -11.82061, -77.16482]],
    'Puente Piedra': [['Av. Rosa Luz 1372', -11.88206, -77.07183], ['Av. Saenz Peña 961', -11.86791, -77.07465]],
    'Carabayllo': [['Av. Camino Real 1825', -11.86937, -77.03016], ['Calle 5 1638', -11.84256, -77.05010]],
    'Comas': [['Av. 22 de Agosto 1301', -11.94620, -77.06027], ['Av. 22 de Agosto 591', -11.94517, -77.06646]],
    'Los Olivos': [['Av. Angélica Gamarra 1357', -12.00531, -77.06803], ['Av. Los Jazmines 326', -11.98022, -77.07805]],
    'Independencia': [['María Parado de Bellido 1772', -11.99603, -77.05504], ['Los Aravicus 1020', -11.98775, -77.05705]],
    'San Martín de Porres': [['Av. Alcides Vigo 1768', -12.00421, -77.09487], ['Av. Canta Callao 1491', -11.98731, -77.10374]],
    'San Juan de Lurigancho': [['Av. 13 de Enero 530', -12.00380, -77.00242], ['Av. Canto Grande 615', -11.97978, -77.01168]],
    'Rímac': [['Av. 9 de Octubre 830', -12.04199, -77.02143], ['Av. Domingo Angulo 1627', -12.03252, -77.02727]],
    'Cercado de Lima': [['Jr. Rufino Torrico 1406', -12.04949, -77.03805], ['Jr. Cangallo 1580', -12.05145, -77.02113]],
    'Breña': [['Av. 28 de Julio 283', -12.06527, -77.04566], ['Jr. Loreto 1201', -12.06352, -77.05312]],
    'Jesús María': [['Av. Eduardo Avaroa 689', -12.08812, -77.05063], ['Av. de la Peruanidad 388', -12.06492, -77.03924]],
    'Pueblo Libre': [['Av. Santa Gertrudis 1541', -12.06792, -77.07360], ['Av. Simón Bolivar 1282', -12.07218, -77.06881]],
    'Magdalena del Mar': [['Jr. Miguel Grau 150', -12.09226, -77.07422], ['Av. Brasil 844', -12.09485, -77.07023]],
    'San Miguel': [['Av. Mariano Cornejo 964', -12.06849, -77.07790], ['Calle Los Tulipanes 916', -12.06426, -77.07832]],
    'Callao': [['Av. Carlos Alberto Izaguirre 1299', -11.98715, -77.11607], ['Av. Perú 1120', -12.02972, -77.09529]],
    'Bellavista': [['Av. Elmer Faucett 338', -12.05568, -77.09765], ['Av. República de Venezuela 1137', -12.06241, -77.09725]],
    'Carmen de la Legua': [['Av. 12 de Octubre 915', -12.03831, -77.09115], ['Av. 28 de Julio 1829', -12.04577, -77.09791]],
    'La Perla': [['Av. de los Insurgentes 1255', -12.07187, -77.10499], ['Av. de La Marina 1081', -12.06808, -77.11506]],
    'La Punta': [['Av. Agustín Gamarra 1160', -12.06736, -77.15806], ['Av. Almirante Miguel Grau 1278', -12.07275, -77.16364]],
    'Ventanilla': [['Av. Los Cedros 1668', -11.83517, -77.13552], ['Av. Bolivia 1775', -11.83801, -77.12392]],
    'Mi Perú': [['Av. Cuzco 1543', -11.85432, -77.12079], ['Av. Tumbes 1916', -11.85175, -77.12181]]
  };
  Object.values(ADDRESS_BOOK).forEach((list) => list.forEach((x) => x.push(snap(x[1], x[2]))));

  /* Escenario ampliado solo para el laboratorio de rutas (12 viviendas ficticias en calles reales). */
  // Franjas repartidas para que la jornada sea factible y el orden no sea obvio.
  const LAB_SLOTS = ['08:00–10:00', '10:00–12:00', '08:00–10:00', '10:00–12:00', '12:00–14:00', '10:00–12:00', '12:00–14:00', '14:00–16:00', '14:00–16:00', '16:00–18:00', '16:00–18:00', '14:00–16:00'];
  const LAB = [];
  const LAB_DEFS = [
    ['Av. Tomás Valle 310', -12.01211, -77.07513, 'San Martín de Porres'],
    ['Av. Panamericana Norte 1374', -12.00411, -77.06220, 'Los Olivos'],
    ['Av. Los Olivos 1062', -11.98518, -77.09404, 'San Martín de Porres'],
    ['Calle Los Pinos 1087', -11.97877, -77.09171, 'San Martín de Porres'],
    ['Av. Tomás Valle 1840', -12.00985, -77.06665, 'San Martín de Porres'],
    ['Av. Río Marañon 1383', -11.97178, -77.07604, 'Los Olivos'],
    ['Av. Universitaria 1035', -12.00605, -77.08279, 'San Martín de Porres'],
    ['Av. Santiago Antúnez de Mayolo 1061', -11.99567, -77.08087, 'Los Olivos'],
    ['Av. Gerrado Unger 614', -11.97662, -77.06025, 'Los Olivos'],
    ['Av. Carlos Alberto Izaguirre 923', -11.98988, -77.06467, 'Los Olivos'],
    ['Av. Indoamerica 1222', -11.98644, -77.05306, 'Independencia'],
    ['Av. Los Alisos 1530', -11.98388, -77.07203, 'Los Olivos']
  ];
  LAB_DEFS.forEach((x, li) => LAB.push(['Vivienda ' + String(li + 1).padStart(2, '0'), snap(x[1], x[2]), LAB_SLOTS[li], x[0], x[3]]));

  /* ---------- 8 citas de ejemplo ----------
   * [n°, nombre, teléfono, zona, dirección, estado, contratista, cuadrilla,
   *  [lat, lng], días desde la solicitud (negativo = pasado), día de visita (offset), franja,
   *  intentos de contacto, dirección validada, DNI ficticio, token del link único] */
  const SEED = [
    ['1041', 'Carlos Mendoza', '912 345 601', 'San Martín de Porres', 'Av. Los Alisos 1748', [-11.98323, -77.05877], 'Franja ofrecida', 'A', null, -1, 0, '10:00–12:00', 1, false, '45128731', 'c8Kx2Q'],
    ['1042', 'Lucía Ramírez', '923 456 602', 'San Martín de Porres', 'Av. 12 de Octubre 986', [-12.00956, -77.08769], 'Confirmada', 'A', '1', -1, 0, '12:00–14:00', 1, true, '47019264', 'L4mZp9'],
    ['1043', 'Valeria Torres', '934 567 603', 'Jesús María', 'Av. Brasil 702', [-12.08549, -77.06224], 'En camino', 'B', '2', -2, 0, '10:00–12:00', 1, true, '40877315', 'V7tR3w'],
    ['1044', 'Diego Salazar', '945 678 604', 'San Martín de Porres', 'Av. Germán Aguirre 118', [-12.01137, -77.07027], 'Pendiente de contacto', 'A', null, -2, null, null, 2, true, '43560982', 'D2sQ8n'],
    ['1045', 'Mariana Flores', '956 789 605', 'San Martín de Porres', 'Av. Los Olivos 406', [-11.98857, -77.08106], 'Realizada', 'A', '1', -2, 0, '08:00–10:00', 1, true, '46231570', 'M9fP4k'],
    ['1046', 'Gabriel Paredes', '967 890 606', 'Bellavista', 'Av. Alfredo Palacios 1906', [-12.05833, -77.12159], 'Reprogramada', 'B', '3', -1, 1, '08:00–10:00', 1, true, '41982046', 'G5pW1x'],
    ['1047', 'Camila Rojas', '978 901 607', 'Cercado de Lima', 'Av. Tacna 1038', [-12.04544, -77.03694], 'Cancelada', 'B', null, -1, 0, '14:00–16:00', 1, true, '48705613', 'C3rJ6v'],
    ['1048', 'Mateo Vega', '989 012 608', 'Callao', 'Av. República de Argentina 1170', [-12.05003, -77.11719], 'Cliente ausente', 'B', '3', -3, 0, '08:00–10:00', 1, true, '42390857', 'T6vN2m'],
    /* Citas adicionales para ver las rutas de las 3 cuadrillas de cada contratista */
    ['1049', 'Rosa Huamán', '921 334 509', 'Los Olivos', 'Av. Los Alisos 837', [-11.98439, -77.06762], 'Confirmada', 'A', '1', -1, 0, '10:00–12:00', 1, true, '47120385', 'R4hT8q'],
    ['1050', 'Jorge Quispe', '932 445 610', 'San Martín de Porres', 'Av. El Pacífico 632', [-11.99632, -77.06258], 'Recordada', 'A', '1', -2, 0, '14:00–16:00', 1, true, '43219876', 'J7qP2x'],
    ['1051', 'Patricia Ccori', '943 556 711', 'Los Olivos', 'Av. Los Alisos 1055', [-11.98265, -77.08389], 'Confirmada', 'A', '1', -1, 0, '16:00–18:00', 1, true, '45987123', 'P2cC9k'],
    ['1052', 'Luis Chávez', '954 667 812', 'Comas', 'Av. Gerardo Unger 1670', [-11.94046, -77.06718], 'Realizada', 'A', '2', -2, 0, '08:00–10:00', 1, true, '40123987', 'L8vZ3m'],
    ['1053', 'Milagros Rojas', '965 778 913', 'Comas', 'Av. Universitaria 1754', [-11.93115, -77.05440], 'En camino', 'A', '2', -1, 0, '10:00–12:00', 1, true, '46785231', 'M3rJ7w'],
    ['1054', 'Óscar Mamani', '976 889 014', 'Comas', 'Av. Francisco Bolognesi 1242', [-11.92075, -77.04186], 'Confirmada', 'A', '2', -1, 0, '12:00–14:00', 1, true, '42876510', 'O6mN4p'],
    ['1055', 'Karina Paz', '987 990 115', 'Comas', 'Av. Universitaria 1958', [-11.94237, -77.06057], 'Recordada', 'A', '2', -2, 0, '14:00–16:00', 1, true, '48230176', 'K9pZ5t'],
    ['1056', 'Héctor Salas', '918 101 216', 'San Juan de Lurigancho', 'Jr. Piedra Luna 1802', [-11.99077, -77.00346], 'Realizada', 'A', '3', -2, 0, '08:00–10:00', 1, true, '41567289', 'H2sL6y'],
    ['1057', 'Daniela Vargas', '929 212 317', 'San Juan de Lurigancho', 'Av. Próceres de la Independencia 748', [-12.01314, -77.00215], 'Confirmada', 'A', '3', -1, 0, '10:00–12:00', 1, true, '47651230', 'D5vG8r'],
    ['1058', 'Ricardo Llanos', '939 323 418', 'San Juan de Lurigancho', 'Av. Los Postes Oeste 1977', [-11.99778, -77.01121], 'Reprogramada', 'A', '3', -2, 0, '12:00–14:00', 1, true, '44098712', 'R1lK3s'],
    ['1059', 'Silvia Tello', '949 434 519', 'San Juan de Lurigancho', 'Jr. Las Marticarias 301', [-12.00462, -77.01412], 'Confirmada', 'A', '3', -1, 0, '16:00–18:00', 1, true, '45612309', 'S8tW2n'],
    ['1060', 'Fernando Ríos', '959 545 620', 'Cercado de Lima', 'Jr. Madre de Dios 1511', [-12.06962, -77.03458], 'Realizada', 'B', '1', -2, 0, '08:00–10:00', 1, true, '40987654', 'F4rQ7d'],
    ['1061', 'Gloria Soto', '969 656 721', 'Cercado de Lima', 'Jr. Sandía 630', [-12.05513, -77.03099], 'Confirmada', 'B', '1', -1, 0, '10:00–12:00', 1, true, '46543210', 'G7sB1h'],
    ['1062', 'Manuel Ortiz', '979 767 822', 'Cercado de Lima', 'Av. Abancay 1988', [-12.04973, -77.02780], 'Recordada', 'B', '1', -1, 0, '12:00–14:00', 1, true, '43345678', 'M6oX9c'],
    ['1063', 'Elena Cárdenas', '989 878 923', 'Cercado de Lima', 'Av. Alfonso Ugarte 971', [-12.04049, -77.04315], 'Confirmada', 'B', '1', -2, 0, '14:00–16:00', 1, true, '47890123', 'E3cF5j'],
    ['1064', 'Raúl Guerrero', '917 989 024', 'Pueblo Libre', 'Av. Manuel Cipriano Dulanto 1590', [-12.07565, -77.07625], 'Realizada', 'B', '2', -2, 0, '08:00–10:00', 1, true, '42210987', 'R9gU4v'],
    ['1065', 'Teresa Núñez', '927 090 125', 'Magdalena del Mar', 'Plaza Independencia 231', [-12.09068, -77.07004], 'Confirmada', 'B', '2', -1, 0, '12:00–14:00', 1, true, '45678901', 'T2nY6b'],
    ['1066', 'Iván Cruz', '937 101 226', 'San Miguel', 'Jr. Prolongación Ayacucho 645', [-12.08522, -77.07531], 'Confirmada', 'B', '2', -1, 0, '14:00–16:00', 1, true, '41234567', 'I5cH3q'],
    ['1067', 'Nora Medina', '947 212 327', 'Callao', 'Jr. El Sol 858', [-12.04934, -77.10924], 'Confirmada', 'B', '3', -1, 0, '10:00–12:00', 1, true, '48765432', 'N8mD2z'],
    ['1068', 'Alberto Pinto', '957 323 428', 'Bellavista', 'Jr. Colina 498', [-12.06557, -77.12115], 'Recordada', 'B', '3', -2, 0, '12:00–14:00', 1, true, '40345678', 'A1pR7e'],
    ['1069', 'Lourdes Vega', '967 434 529', 'Bellavista', 'Av. del Pescador 1854', [-12.05688, -77.10749], 'Confirmada', 'B', '3', -1, 0, '14:00–16:00', 1, true, '46109876', 'L4vS8u'],
    ['1070', 'Pedro Zamora', '977 545 630', 'Callao', 'Av. Comandante Pérez Salmón 399', [-12.05357, -77.11482], 'Confirmada', 'B', '3', 0, 1, '10:00–12:00', 1, true, '43987650', 'P7zA1g'],
    ['1071', 'Carmen Ruiz', '987 656 731', 'La Perla', 'Av. Víctor Raúl Haya de la Torre 1976', [-12.06354, -77.10856], 'Confirmada', 'B', '3', -1, 1, '12:00–14:00', 1, true, '47012398', 'C6rM4f'],
    ['1072', 'Julio Paredes', '916 767 832', 'San Martín de Porres', 'Av. El Pacífico 288', [-11.99525, -77.05873], 'Confirmada', 'A', '1', -1, 1, '08:00–10:00', 1, true, '42567801', 'J3pT9a'],
    ['1073', 'Ana Torres', '926 878 933', 'San Martín de Porres', 'Av. Francisco Bolognesi 1024', [-12.00384, -77.05793], 'Confirmada', 'A', '1', 0, 1, '10:00–12:00', 1, true, '45321098', 'A8tE5k'],
    ['1074', 'Víctor Huerta', '936 989 034', 'Los Olivos', 'Jr. Pariahuanca 1349', [-11.97972, -77.07439], 'Franja ofrecida', 'A', null, 0, 1, '14:00–16:00', 1, true, '44876012', 'V2hU6c']
  ];

  H.data = {
    today, addDays, dow, diffDays, nextWorkday, slotsFor, slotWindow, SLOTS, STATUSES, ZONES,
    CONTRACTORS, CREWS, CREW_SLOT_CAPACITY, CREW_DAY_CAPACITY, SUPPORT_KM, SUPPORT_DETOUR, CREW_ZONES, nodes, edges, adj, CLASSES, INCIDENTS, PLACES,
    ADDRESS_BOOK, LAB, SEED, snap, decode, districts: Object.fromEntries(Object.entries(GEO.districts).map(([k, v]) => [k, decode(v)])), source: GEO.source
  };
})();
