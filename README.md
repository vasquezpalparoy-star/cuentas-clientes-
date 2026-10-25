# Grafiplot — Cuentas de clientes

Panel de clientes, trabajos, abonos y saldos con Firebase.

- Administración con correo y contraseña, restringida a usuarios habilitados.
- Portal público de consulta con enlace aleatorio, sin registro ni contraseña.
- Cada enlace consulta únicamente un estado de cuenta; no descarga la lista de clientes.
- Copias y restauración JSON, exportación PDF e impresión.
- En Android y pantallas pequeñas, la primera pantalla muestra solo los clientes.
  Al abrir uno aparecen sus trabajos, pagos y saldo; «Clientes» vuelve a la lista.
- Los formularios bloquean los toques repetidos mientras se guarda. Cada registro
  conserva el mismo ID al reintentar tras una conexión lenta o una confirmación
  perdida, para que un trabajo o abono se guarde una sola vez. Las transacciones
  conservan los cambios recientes del cliente y actualizan su consulta pública.

**Configuración obligatoria:** sigue [CONFIGURAR-ACCESO.md](CONFIGURAR-ACCESO.md)
para habilitar la cuenta administradora y publicar las reglas de Firestore.
Los archivos del repositorio por sí solos no cambian las reglas en producción.

Los enlaces anteriores con `cli_…` deben reemplazarse desde el botón de compartir
del panel. Los nuevos enlaces muestran nombre y movimientos, sin teléfono,
DNI/RUC, notas privadas ni códigos de operación.

## Pruebas

```
npm ci
npm run test:ui
npm run test:rules
```

Se prueban inicio/cierre de sesión, autorización, guardado, proyección pública,
lectura individual y denegación de escrituras/listados sin permiso.
Las reglas se verifican en el emulador, con un proyecto demo.

Las pruebas de interfaz incluyen navegación móvil, doble/triple pulsación,
reintentos con confirmación perdida y conservación de cambios remotos.

