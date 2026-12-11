# Upper | Gestión de flota

Prototipo web adaptable para coordinar traslados de pasajeros en vans y Mercedes-Benz Sprinter entre Iquique, faena Collahuasi y Antofagasta.

## Demo

Cuando termine la publicación automática, estará disponible en:

https://gamatransportesiqq-glitch.github.io/upper-gestion-flota-demo/

## Funcionalidades del prototipo

- Resumen diario de viajes, pasajeros y asignación de vehículos.
- Registro de solicitudes por empresa, ruta, fecha, hora y cantidad de pasajeros.
- Asignación de vans y actualización de estados del viaje.
- Vista de flota y vista de conductor.
- Acceso explícito al GPS del dispositivo desde la vista de conductor.
- Persistencia local en el navegador mediante `localStorage`.

Los datos de vehículos, patentes, conductores y viajes que aparecen inicialmente son de demostración y deben confirmarse antes de usarlos en operaciones reales.

## Ejecutar localmente

No requiere dependencias ni compilación. Desde la carpeta del proyecto, inicia un servidor local:

```sh
python3 -m http.server 8000
```

Abre `http://localhost:8000`. El GPS del navegador funciona en `localhost` o en un sitio servido mediante HTTPS, y requiere permiso explícito del conductor.

## Alcance actual y siguiente etapa

Este prototipo guarda cambios solo en el navegador donde se ingresan. No incluye cuentas, base de datos ni sincronización entre el coordinador y los teléfonos de los conductores; por tanto, el GPS no se transmite ni se muestra en un mapa real. Para operar con varias personas se debe agregar un backend con autenticación, almacenamiento compartido y actualizaciones de ubicación autorizadas.
