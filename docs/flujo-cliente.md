# Flujo del cliente (QR / enlace)

```mermaid
flowchart TD
  A[Escanea el QR o abre el enlace] --> B{¿Acepta el uso de sus datos?}
  B -- No --> B1[No puede continuar: se explica por qué]
  B -- Sí --> C[Nombre completo] --> D[DNI 8 dígitos] --> E[Celular 9XXXXXXXX]
  E --> E1{¿Ya tiene una cita abierta con ese DNI y celular?}
  E1 -- Sí --> E2[Ver mi cita con su enlace personal]
  E1 -- No --> F[Código SMS de 6 dígitos]
  F --> F1{¿Correcto?}
  F1 -- No, 3 intentos --> F2[Bloqueo 15 min]
  F1 -- Sí --> G[Dirección + pin en el mapa / GPS]
  G --> G1{¿Dentro de los 23 distritos de cobertura?}
  G1 -- No --> G2[Fuera de cobertura: corregir ubicación]
  G1 -- Sí --> H[Horarios con cupo en 3 días hábiles]
  H --> I[Quién recibe al técnico] --> J[Recordatorios: chat, calendario, push]
  J --> K[Resumen editable] --> L[(Base de datos: citas + DNI cifrado + consentimiento)]
  L --> M[Código de visita 4 dígitos + enlace personal + .ics]
  M --> N[Recordatorios 24 h y 2 h] --> O[Técnico en camino: mapa en vivo]
  O --> P{Técnico pide el código}
  P -- Correcto --> Q[Presencia verificada]
  P -- Nadie atiende --> R[Ausente: llamada + 10 min + foto]
```

| Caso borde | Qué pasa |
|---|---|
| No acepta el consentimiento | No avanza; mensaje explicando que es obligatorio |
| Nombre de una palabra o con números | Error en el campo, se registra el error en Reportes |
| DNI con menos de 8 dígitos o repetido (11111111) | Error en el campo |
| Celular sin 9 inicial / con +51 / espacios | Se normaliza `+51 987 654 321` → `987654321`; si no empieza con 9, error |
| Ya tiene una cita abierta | Se le lleva a su enlace personal (no se duplica) |
| Código SMS incorrecto 3 veces | Bloqueo de 15 minutos |
| Código vencido (10 min) | Pide uno nuevo (reenvío disponible a los 30 s) |
| Pin fuera de los 23 distritos | "Fuera de cobertura", puede corregir |
| Pin a más de 300 m de su GPS | Se guarda con "Dirección por validar" para Pluz |
| No hay cupos | Mensaje para intentar más tarde |
| Cierra la página a mitad | Evento "abandono" en el paso en que estaba |
| Pide borrar sus datos | Verifica los 3 últimos dígitos del DNI; se anonimiza y se borra el DNI |
