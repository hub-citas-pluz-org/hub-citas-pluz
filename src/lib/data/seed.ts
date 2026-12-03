/* 34 citas de ejemplo: datos INVENTADOS (nombres, teléfonos, DNI y numeración de viviendas ficticios;
 * las calles son reales, en los distritos de cobertura de Pluz). Generadas con tools/build_samples.py.
 * [n°, nombre, teléfono, zona, dirección, [lat, lng], estado, contratista, cuadrilla,
 *  días desde la solicitud (negativo = pasado), día de visita (offset), franja,
 *  intentos de contacto, dirección validada, DNI ficticio, token del link único] */
import type { ContractorId, Status, Zone } from './constants';

export type SeedRow = [string, string, string, Zone, string, [number, number], Status, ContractorId, string | null, number, number | null, string | null, number, boolean, string, string];

export const SEED: SeedRow[] = [
    ['1041', 'Carlos Mendoza', '912 345 601', 'San Martín de Porres', 'Av. Los Alisos 1748', [-11.98323, -77.05877], 'Franja ofrecida', 'A', null, -1, 0, '10:00–12:00', 1, false, '45128731', 'c8Kx2Q'],
    ['1042', 'Lucía Ramírez', '923 456 602', 'San Martín de Porres', 'Av. 12 de Octubre 986', [-12.00956, -77.08769], 'Confirmada', 'A', '1', -1, 0, '12:00–14:00', 1, true, '47019264', 'L4mZp9'],
    ['1043', 'Valeria Torres', '934 567 603', 'Jesús María', 'Av. Brasil 702', [-12.08549, -77.06224], 'En camino', 'B', '2', -2, 0, '10:00–12:00', 1, true, '40877315', 'V7tR3w'],
    ['1044', 'Diego Salazar', '945 678 604', 'San Martín de Porres', 'Av. Germán Aguirre 118', [-12.01137, -77.07027], 'Pendiente de contacto', 'A', null, -2, null, null, 2, true, '43560982', 'D2sQ8n'],
    ['1045', 'Mariana Flores', '956 789 605', 'San Martín de Porres', 'Av. Los Olivos 406', [-11.98857, -77.08106], 'Realizada', 'A', '1', -2, 0, '08:00–10:00', 1, true, '46231570', 'M9fP4k'],
    ['1046', 'Gabriel Paredes', '967 890 606', 'Bellavista', 'Av. Alfredo Palacios 1906', [-12.05833, -77.12159], 'Reprogramada', 'B', '3', -1, 1, '08:00–10:00', 1, true, '41982046', 'G5pW1x'],
    ['1047', 'Camila Rojas', '978 901 607', 'Cercado de Lima', 'Av. Tacna 1038', [-12.04544, -77.03694], 'Cancelada', 'B', null, -1, 0, '14:00–16:00', 1, true, '48705613', 'C3rJ6v'],
    ['1048', 'Mateo Vega', '989 012 608', 'Callao', 'Av. República de Argentina 1170', [-12.05003, -77.11719], 'Cliente ausente', 'B', '3', -3, 0, '08:00–10:00', 1, true, '42390857', 'T6vN2m'],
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
