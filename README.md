# Custodia Digital

Software de auditoría de seguridad para el caso académico de una municipalidad ficticia. La aplicación se ejecuta en el equipo de desarrollo y, en este equipo, está conectada al proyecto Supabase Custodia Digital. La instancia PostgreSQL independiente del puerto 55432 sigue disponible para pruebas locales.

La versión de producción se publica en [custodia-digita.vercel.app](https://custodia-digita.vercel.app/).

## Iniciar en este equipo

Desde la carpeta del proyecto, con Node.js 22 o superior:

~~~powershell
npm.cmd ci
npm.cmd run serve
~~~

Abre [Custodia Digital](http://127.0.0.1:3000). Las contraseñas de las cuentas alojadas están en `.data/accesos-supabase.txt`. El primer ingreso de Administración del sistema o Jefatura de Seguridad pide configurar un autenticador TOTP. La aplicación usa Supabase Auth y la clave publicable del proyecto. La contraseña de PostgreSQL se utiliza para administración directa de la base.

El comando `serve` compila y abre una versión local estable para usar y presentar el sistema. Para volver a abrir la última compilación, usa `npm.cmd start`. `npm.cmd run dev` activa la recarga automática mientras editas el código.

## Usar la base de prueba local

Para volver al modo local en este equipo, conserva una copia de `.env.local` y restaura `.data/local-dev.env` como `.env.local`. Inicia la instancia con `pwsh -NoProfile -File scripts/postgres-local.ps1` y vuelve a ejecutar `npm.cmd run serve`. Las cuentas de la instancia local se guardan en `.data/accesos-demo.txt`.

Con pgAdmin, importa scripts/pgadmin-custodia.json desde Tools > Import/Export Servers. También puedes registrar un servidor con host 127.0.0.1, puerto 55432, base de mantenimiento custodia y usuario custodia_app. La contraseña de esa cuenta se guarda como app en .data/postgres-config.json. Usa esta cuenta de base para inspección y tareas de desarrollo. La operación normal se realiza con los perfiles de la aplicación.

En un equipo sin PostgreSQL nativo, ejecuta npm run setup en una carpeta de trabajo nueva. PostgreSQL embebido persiste en .data/postgres-embebido y utiliza las mismas migraciones. El modo local está previsto para un servidor enlazado a 127.0.0.1.

## Recorrido para la defensa

1. Ingresa con la cuenta analista `franz@custodia.test`. En **Mesa de trabajo** abre **Expedientes digitales · revisión de accesos**. La casuística ACC-021 muestra una cuenta que conservó acceso a expedientes después de un cambio de puesto.
2. En **Analizar el riesgo (C09)** abre la tabla del mismo escenario. MAGERIT estima el efecto de una salvaguarda sobre el activo, OCTAVE Allegro pondera las consecuencias organizacionales y la guía de la PCM ubica la exposición en la matriz 5 × 5. Despliega los cálculos y la comparación de fortalezas y limitaciones. El analista responsable puede registrar sus valoraciones y adjuntar el acta al checklist.
3. En **Cifrar y recuperar un PDF (C14)** elige el documento y pulsa **Probar intercambio**. César transforma sus letras. AES-256-GCM cifra su contenido y RSA-OAEP protege la clave AES con la llave pública del destinatario. Comprueba las huellas del original, del sobre y del PDF recuperado. Revisa las pruebas con otra llave y con un sobre alterado.
4. En **Firmar y validar (C13)** firma el mismo PDF. Guarda la firma separada, el certificado y la lista de revocación. La CA de práctica puede revocar el certificado. Al volver a verificar, el software distingue la firma matemática del documento y la confianza actual en el firmante. El segundo escenario permite comprobar también reemplazo y vencimiento.
5. En **Verificar la integridad (C05)** compara el PDF con la huella guardada por PostgreSQL. En **Comprobar el canal (C12)** usa la versión HTTPS publicada para consultar el protocolo TLS negociado y el certificado del sitio.
6. Adjunta los registros de las pruebas. Abre **Checklist de la evaluación** y expande un control para ver sus evidencias y los resultados registrados. La persona de Jefatura de Seguridad asignada entra con su contraseña y autenticador, contrasta la evidencia y decide **Cumple**, **No cumple** o **No aplica**. Los pendientes y hallazgos abiertos impiden el cierre. Un hallazgo guarda su corrección y el historial de decisiones.
7. En **Marco normativo** elige el expediente y despliega una de las cuatro referencias. Cada artículo indica su relación con el proceso, los controles que lo respaldan y su estado. El informe cerrado se puede compartir con Docente evaluador, que consulta los resultados resumidos.

El intercambio manual entre oficinas se practica en C14 con dos pestañas. El destinatario conserva su llave privada en la pestaña donde la generó. Entrega al remitente la llave pública y valida su huella por un canal confiable. El remitente descarga el sobre `.custodia-hibrido` y lo entrega al destinatario, que recupera el PDF.

En C13 la autoridad certificadora y el firmante se generan en el navegador para el ejercicio. Al verificar un archivo de otro participante, se solicita la huella de la autoridad por un canal de confianza y su lista de revocación vigente. La aplicación también conserva la práctica anterior de firma separada RSA-PSS con huella de llave pública.

## Cómo se protege la información

| Componente | Decisión |
| --- | --- |
| Identidad | Cuentas de Supabase Auth al configurar el modo Supabase. En local se usan contraseñas derivadas con scrypt, sesiones opacas revocables, límites de intentos y TOTP para Jefatura de Seguridad y Administración del sistema. |
| Autorización | El esquema privado cd niega acceso directo desde los roles de navegador. La RPC valida identidad, estado activo, segundo factor, rol, área y asignación. Los lectores solo acceden al resumen de los informes compartidos. |
| Evidencias | PDF, PNG y JPEG de hasta 3 MB, con validación de extensión, tipo declarado y firmas del formato. Se sirve descarga autenticada. Los bytes se guardan en una tabla privada de PostgreSQL junto con los metadatos y la huella SHA-256 calculada en la base. |
| Cifrado de archivos | La herramienta usa AES-256-GCM, salt e IV aleatorios y PBKDF2-HMAC-SHA-256. El archivo .custodia lleva el nombre cifrado. La frase y los bytes permanecen en el navegador. |
| Trazabilidad | Versiones de controles, verificaciones independientes, protección contra revisiones obsoletas, bitácora y bloqueos contra actualización o borrado de la evidencia, las revisiones y la bitácora. |
| Incidentes | Etapas definidas, hora de conocimiento, clasificación, medidas y borrador simulado. Los plazos de referencia registrados apoyan la revisión del responsable. |
| Publicación | La web publicada usa HTTPS y Supabase Auth. C12 comprueba la conexión TLS del dominio configurado. La sesión desde loopback usa HTTP. |

Guardar los adjuntos en PostgreSQL mantiene la evidencia y su hash en la misma transacción y permite restaurarlos juntos. Para anexos mayores o más volumen conviene planificar una migración a un almacén privado de objetos. El laboratorio de firma usa una CA de prueba. Las fuentes legales y la relación con la rúbrica están en el anteproyecto, junto a la carpeta del código.

## Verificación y respaldos

~~~powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
~~~

Con la instancia PostgreSQL local activa y el modo local configurado, también puedes ejecutar:

~~~powershell
node scripts/smoke.mjs
pwsh -NoProfile -File scripts/backup-local.ps1 -Verify
~~~

El último comando crea un respaldo de la instancia local en `.data/backups`, lo restaura en una base temporal separada y compara las huellas de los archivos. Guarda el respaldo y las credenciales locales en un lugar de acceso restringido. El dump contiene datos de aplicación, sesiones, hashes de cuentas de prueba y adjuntos. Para recuperar TOTP del modo local, conserva por separado la clave de cifrado del entorno local.

## Configuración de un proyecto Supabase dedicado

1. Aplica supabase/migrations en el orden numérico. Las migraciones crean el esquema de Custodia Digital, la RPC y el catálogo inicial.
2. Configura CD_MODE=supabase, SUPABASE_URL y SUPABASE_PUBLISHABLE_KEY en .env.local. Ajusta APP_URL al origen desde el que abrirás la aplicación. Mantener allí las variables de servidor.
3. Crea la primera identidad en Supabase Authentication. En el SQL Editor, registra su UUID en cd.profiles con role admin y active true. Los perfiles se asignan a identidades existentes y cada administrador configura TOTP al ingresar.
4. Para invitar desde el software, configura SUPABASE_SECRET_KEY solo en el servidor y SMTP en Supabase. Se puede usar Authentication para crear identidades y luego asignarlas desde Administración sin configurar la clave secreta en esta aplicación.
5. Agrega APP_URL a los destinos de redirección de Auth. En las plantillas de invitación y recuperación usa un enlace al punto de verificación local:

   ~~~text
   {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite
   {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery
   ~~~

   Site URL debe coincidir con APP_URL. Crea después las áreas, procesos y cuentas académicas que necesites. Las claves, sesiones y contraseñas de demostración local pertenecen a la base local.

La UI y las rutas HTTP están en app. Los permisos y transiciones de negocio viven en supabase/migrations. Las pruebas de regresión del flujo están en tests/workflows.test.mjs.

## Acceso de demostración

La migración `20261130132500_reactivar_segundo_factor.sql` vuelve a exigir TOTP para Administración del sistema y Jefatura de Seguridad. La excepción temporal de segundo factor se controla en `cd.demo_password_only`. Solo una conexión de administración de la base puede habilitarla para perfiles concretos de la demo. El segundo factor se conserva para los perfiles que no figuran en esa tabla.

Para volver a exigir el autenticador a todos, ejecuta `update cd.demo_password_only set enabled=false where enabled;` en el proyecto dedicado. El cambio tiene efecto al abrir el panel o llamar a la API con una sesión de nivel inicial. Los autenticadores vinculados se conservan.

En Vercel configura `CD_MODE=supabase`, `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY` como variables del proyecto. Fija `APP_URL` al origen HTTPS de producción. En Supabase Auth configura el mismo origen en Site URL y permite su ruta `/activar` para recuperar el acceso.
