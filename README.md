# FN-MessageBot

Aplicación de escritorio para Windows que permite componer, previsualizar, enviar y programar mensajes de Discord con un bot propio, sin escribir código.

> **Estado:** en desarrollo inicial. Todavía no hay una versión utilizable.

## Qué hará

- Texto con el formato de Discord, menciones, embeds con color, imágenes y botones de enlace.
- Vista previa en vivo y envío a un canal de pruebas.
- Plantillas reutilizables y envíos programados.
- Historial para editar o borrar mensajes ya enviados por el bot.

Los envíos programados requieren que el PC esté encendido y la aplicación abierta.

## Desarrollo

Requiere Windows y Node.js 24.

```bash
npm ci
npm run dev
```

| Comando                 | Uso                                                     |
| ----------------------- | ------------------------------------------------------- |
| `npm run lint`          | Estilo y errores comunes                                |
| `npm run typecheck`     | Tipos                                                   |
| `npm test`              | Pruebas unitarias y de integración                      |
| `npm run build`         | Compilación, necesaria antes de los comandos siguientes |
| `npm run test:e2e`      | Pruebas sobre la aplicación                             |
| `npm run package:dir`   | Aplicación sin instalador, en `release/win-unpacked`    |
| `npm run test:packaged` | Prueba de la aplicación empaquetada                     |
| `npm run package`       | Instalador y versión portable, en `release`             |

El instalador no está firmado, por lo que Windows SmartScreen puede mostrar un aviso.

## Licencia

[MIT](LICENSE)
