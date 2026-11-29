# Custodia Digital

Software de auditoría de seguridad para el caso académico de una municipalidad ficticia. La aplicación se ejecuta en el equipo de desarrollo y, en este equipo, está conectada al proyecto Supabase Custodia Digital. La instancia PostgreSQL independiente del puerto 55432 sigue disponible para pruebas locales.

## Iniciar en este equipo

Desde la carpeta del proyecto, con Node.js 22 o superior:

~~~powershell
npm.cmd ci
npm.cmd run serve
~~~

Abre [Custodia Digital](http://127.0.0.1:3000). Las contraseñas de las cuentas alojadas están en `.data/accesos-supabase.txt`. El primer ingreso de un administrador o auditor pide configurar un autenticador TOTP. La aplicación usa Supabase Auth y la clave publicable del proyecto. La contraseña de PostgreSQL se utiliza para administración directa de la base.

El comando `serve` compila y abre una versión local estable para usar y presentar el sistema. Para volver a abrir la última compilación, usa `npm.cmd start`. `npm.cmd run dev` activa la recarga automática mientras editas el código.

## Usar la base de prueba local

Para volver al modo local en este equipo, conserva una copia de `.env.local` y restaura `.data/local-dev.env` como `.env.local`. Inicia la instancia con `pwsh -NoProfile -File scripts/postgres-local.ps1` y vuelve a ejecutar `npm.cmd run serve`. Las cuentas de la instancia local se guardan en `.data/accesos-demo.txt`.

Con pgAdmin, importa scripts/pgadmin-custodia.json desde Tools > Import/Export Servers. También puedes registrar un servidor con host 127.0.0.1, puerto 55432, base de mantenimiento custodia y usuario custodia_app. La contraseña de esa cuenta se guarda como app en .data/postgres-config.json. Usa esta cuenta de base para inspección y tareas de desarrollo. La operación normal se realiza con los perfiles de la aplicación.

En un equipo sin PostgreSQL nativo, ejecuta npm run setup en una carpeta de trabajo nueva. PostgreSQL embebido persiste en .data/postgres-embebido y utiliza las mismas migraciones. El modo local está previsto para un servidor enlazado a 127.0.0.1.

## Recorrido para la defensa

1. Ingresa como franz@custodia.test. Franz Roly Principe Lopez tiene el rol Analista de Mesa de partes y una evaluación en revisión.
2. Abre el control C03 y consulta el hallazgo. Adjunta un PDF, PNG o JPEG ficticio que represente la corrección. Envía la corrección con la evidencia nueva y su explicación.
3. Ingresa como auditoria@custodia.test. Verifica la huella de la evidencia original y compárala con otra copia. Revisa la corrección. El historial conservará «No cumple» y el nuevo resultado «Cumple».
4. Evalúa los demás controles. Usa «Cumple» con evidencia revisada, «No cumple» con plazo de corrección y «No aplica» con justificación. El cierre exige resolver pendientes y hallazgos.
5. Abre el informe cerrado, compártelo con el docente lector y comprueba el acceso desde docente@custodia.test. La cuenta de Tecnología de la muestra sirve para comprobar aislamiento entre áreas.
6. Revisa el riesgo, el incidente que simula un plazo de 48 horas, la gestión de solicitudes de privacidad y los ejercicios de cifrado y firma.
7. En Marco normativo, selecciona la evaluación y expande cada referencia para ver los controles y su estado. El informe también permite imprimir o guardar un PDF.
8. En Cifrado de documentos, protege un archivo de hasta 20 MB y descifra la copia con la misma frase. La operación se ejecuta en el navegador.
9. Abre C12, C13 o C14 desde la evaluación y entra a su prueba técnica. En C12, comprueba el TLS del dominio publicado. En C13, compara el mismo certificado antes y después de publicar la CRL del escenario. En C14, usa el acta ficticia o selecciona un PDF y verifica la huella, el rechazo de la llave ajena y el rechazo del sobre alterado.
10. Desde una evaluación propia con el control pendiente o con hallazgo, adjunta el registro PDF de la prueba como analista. El auditor asignado puede repetir la prueba, verificar la integridad del registro y usarlo al emitir su veredicto.

En C14 también puedes practicar entre dos pestañas o con otro compañero. El destinatario genera el par de llaves y mantiene abierta su pestaña. El remitente verifica la huella de la llave pública, protege el PDF y le entrega el sobre `.custodia-hibrido`. La llave privada de descifrado permanece en memoria en la pestaña que la generó.

En C13, «Firmar y verificar tu propio PDF» genera una firma RSA-PSS separada y una huella de la llave pública para compartir por un canal confiable. Es un ejercicio académico. Los certificados de la CA de práctica tienen un escenario reproducible con dos fechas y listas de revocación X.509 firmadas.

## Cómo se protege la información

| Componente | Decisión |
| --- | --- |
| Identidad | Cuentas de Supabase Auth al configurar el modo Supabase. En local se usan contraseñas derivadas con scrypt, sesiones opacas revocables, límites de intentos y TOTP para auditores y administradores. |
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

La excepción temporal de segundo factor se controla en `cd.demo_password_only`. Solo una conexión de administración de la base puede habilitarla para perfiles concretos de la demo. El segundo factor se conserva para los perfiles que no figuran en esa tabla.

Para volver a exigir el autenticador a todos, ejecuta `update cd.demo_password_only set enabled=false where enabled;` en el proyecto dedicado. El cambio tiene efecto al abrir el panel o llamar a la API con una sesión de nivel inicial. Los autenticadores vinculados se conservan.

En Vercel configura `CD_MODE=supabase`, `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY` como variables del proyecto. El dominio de producción de Vercel se usa como origen cuando `APP_URL` queda vacío. Para usar un dominio propio, configura `APP_URL` con su origen HTTPS y actualiza las URL de Auth en Supabase.


