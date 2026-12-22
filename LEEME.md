# Puesta en marcha
1. Crea un proyecto en supabase.com.
2. En Authentication > Users crea los 2 usuarios (correo y contraseña, confirmados). Desactiva el registro de nuevos usuarios.
3. En schema.sql cambia los dos correos y ejecútalo en SQL Editor. Después ejecuta v2.sql.
4. Pon la URL y la clave pública en config.js.
5. Prueba local: `python3 -m http.server 8000` y abre http://localhost:8000
6. Publica la carpeta en Netlify, Vercel o similar (HTTPS).
7. Instalar: Android (Chrome) menú > Instalar app. iPhone (Safari) Compartir > Agregar a inicio.
