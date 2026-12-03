"""Genera las direcciones de ejemplo (calles reales de geo-data.json, numeración ficticia) para
los 23 distritos de cobertura: libreta del agendamiento rápido, laboratorio de rutas y las 34
citas de ejemplo. Escribe tools/samples.json (lo usa tools/apply_samples.py)."""
import json, math, random

G = json.load(open('src/lib/data/geo-data.json'))
B0 = G['base']
N = [(B0[0] + G['nodes'][2 * i] / 1e5, B0[1] + G['nodes'][2 * i + 1] / 1e5) for i in range(len(G['nodes']) // 2)]
Z = G['zones']
ZONES = ['Ancón', 'Santa Rosa', 'Puente Piedra', 'Carabayllo', 'Comas', 'Los Olivos', 'Independencia',
         'San Martín de Porres', 'San Juan de Lurigancho', 'Rímac',
         'Cercado de Lima', 'Breña', 'Jesús María', 'Pueblo Libre', 'Magdalena del Mar', 'San Miguel',
         'Callao', 'Bellavista', 'Carmen de la Legua', 'La Perla', 'La Punta', 'Ventanilla', 'Mi Perú']
CREW = {
    'A': {'1': [-11.995, -77.075], '2': [-11.935, -77.055], '3': [-12.000, -77.005]},
    'B': {'1': [-12.055, -77.045], '2': [-12.080, -77.075], '3': [-12.050, -77.120]},
}
names = {}
for e in G['edges']:
    for v in (e[0], e[1]):
        if G['names'][e[3]] and e[2] >= 1:
            names.setdefault(v, set()).add((e[2], G['names'][e[3]]))

def km(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(h))

ABBR = [('Avenida ', 'Av. '), ('Jirón ', 'Jr. '), ('Calle ', 'Calle '), ('Pasaje ', 'Psje. ')]
def street(v, major=False):
    opts = sorted(names.get(v, []), key=lambda x: x[0] if major else -x[0])
    if not opts: return None
    n = opts[0][1]
    for a, b in ABBR:
        if n.startswith(a): n = b + n[len(a):]; break
    return n

rnd = random.Random(2026)
used = []
def pick(zone_idx=None, near=None, radius=2.5, exclude_far=0.35):
    cands = [i for i in range(len(N)) if street(i) and (zone_idx is None or Z[i] in zone_idx) and Z[i] >= 0
             and (near is None or km(N[i], near) <= radius) and all(km(N[i], N[u]) > exclude_far for u in used)]
    if not cands: return None
    i = rnd.choice(cands); used.append(i)
    return i

def addr(i):
    return [street(i) + ' ' + str(rnd.randrange(100, 1990)), round(N[i][0], 5), round(N[i][1], 5)]

# Libreta: 2 direcciones por distrito.
book = {}
for k, z in enumerate(ZONES):
    book[z] = []
    for _ in range(2):
        i = pick({k}, exclude_far=0.25)
        if i is not None: book[z].append(addr(i))

# Laboratorio: 12 viviendas en la zona de la Cuadrilla A1 (Los Olivos · San Martín de Porres).
lab = []
for _ in range(12):
    i = pick(None, CREW['A']['1'], 2.6, 0.45)
    lab.append(addr(i) + [ZONES[Z[i]]])

# Citas de ejemplo: cerca del centro de la cuadrilla indicada (o repartidas si no tienen).
seed_specs = json.load(open('tools/seed_specs.json'))
seed = []
for k, (n, contractor, crew) in enumerate(seed_specs):
    c = crew or str(k % 3 + 1)
    i = pick(None, CREW[contractor][c], 2.2, 0.4)
    seed.append({'n': n, 'zone': ZONES[Z[i]], 'address': addr(i)[0], 'pt': [round(N[i][0], 5), round(N[i][1], 5)]})

def place(pt, label):
    v = min((i for i in range(len(N)) if street(i)), key=lambda i: km(N[i], pt))
    return {'label': label, 'address': street(v, True), 'zone': ZONES[Z[v]] if Z[v] >= 0 else 'Cercado de Lima', 'pt': [round(N[v][0], 5), round(N[v][1], 5)]}
places = {
    'baseA': place([-11.991, -77.071], 'Base Contratista A'),
    'baseB': place([-12.052, -77.112], 'Base Contratista B'),
    'sedeAte': place([-12.077, -77.083], 'Sede Pluz San Miguel'),
    'almacen': place([-11.992, -77.052], 'Almacén Independencia'),
}
json.dump({'book': book, 'lab': lab, 'seed': seed, 'places': places}, open('tools/samples.json', 'w'), ensure_ascii=False, indent=1)
print('libreta', sum(len(v) for v in book.values()), 'lab', len(lab), 'citas', len(seed))
print({k: (p['address'], p['zone']) for k, p in places.items()})
