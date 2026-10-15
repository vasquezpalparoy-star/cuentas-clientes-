# Activar el acceso seguro

El código de la web y el APK usa correo y contraseña para administrar. El cliente
abre un enlace aleatorio de lectura, sin cuenta y sin contraseña.

**Subir estos archivos a GitHub no publica las reglas de Firebase.** Hasta
publicarlas, las reglas anteriores de la base de datos siguen vigentes.

En el proyecto Firebase `deuda-de-clientes-cronologico`:

1. Authentication → Sign-in method: habilita **Correo electrónico/contraseña**.
2. Authentication → Users → Add user: crea tu cuenta con tu correo y una
   contraseña que solo tú conozcas. Copia el UID. No envíes tu contraseña por chat.
3. Firestore Database → Data: crea la colección `grafiplotAdmins`, con un
   documento cuyo ID sea exactamente ese UID. Añade el campo booleano
   `enabled` con valor `true`. No uses tu correo como ID del documento.
4. Firestore Database → Rules: reemplaza las reglas por `firestore.rules`
   y pulsa **Publicar**. Estas reglas cierran todo lo que no está permitido
   expresamente; revisa integraciones externas si este mismo proyecto tiene otras apps.
5. Abre la web o el APK e inicia sesión con la cuenta creada. No existe registro
   público de administradores. Una cuenta de correo sin el documento habilitado
   no puede administrar, aunque alguien la cree directamente mediante la API.
6. En cada cliente pulsa **Copiar enlace** y envía el nuevo enlace. Esto crea la
   copia pública de su estado de cuenta. Los enlaces antiguos con `cli_…`
   necesitan reemplazarse: sus identificadores eran predecibles.

La copia pública incluye nombre, trabajos y abonos necesarios para calcular el
saldo. Excluye teléfono, DNI/RUC, notas del cliente, vouchers y códigos de pago.
Las nuevas modificaciones actualizan el estado compartido en el mismo lote de
escritura. Eliminar el cliente elimina también su enlace público.

El enlace funciona como una llave de consulta: quien lo tenga podrá ver ese
estado de cuenta. No comparte la lista de clientes ni permite modificar datos.
No publiques esos enlaces en lugares abiertos.

Para deshabilitar un administrador cambia `enabled` a `false` en Firebase.
La contraseña se recupera desde **Olvidé mi contraseña** en la pantalla de acceso.

Con Firebase CLI autenticada también puedes desplegar solo las reglas:

```
firebase deploy --only firestore:rules --project deuda-de-clientes-cronologico
```

## Verificación local

Con Node.js 20+ y Java 17+:

```
npm ci
npm run test:rules
npm run test:ui
```

Las pruebas usan un proyecto demo y un emulador; no escriben en producción.

## APK

El APK nuevo lleva el mismo identificador y firma que la versión 1.0; puede
instalarse como actualización. La versión 1.0 no incluye acceso con correo:
actualiza todos los dispositivos administradores. Después de publicar las reglas
seguras, el APK viejo ya no podrá administrar con autenticación anónima.
