# VentasYa Online

## Preparar el despliegue

1. En Supabase, ejecuta `supabase_schema.sql` desde el editor SQL. El script puede volver a ejecutarse sobre la base existente. Crea en Supabase Auth al administrador inicial y registra su correo en `public.superadmins` siguiendo el ejemplo del script.
2. En Vercel, vincula este directorio a un proyecto y configura las variables de `.env.example` en el entorno de producción. Usa el número comercial de WhatsApp con código de país, sin espacios. Mantén la clave de servicio exclusivamente en el servidor.
3. Vercel ejecuta `npm run build` y sirve la carpeta `dist` según `vercel.json`. Para compilar localmente, ejecuta `npm ci` y luego `npm run build` con Node.js 22.
4. Tras desplegar, comprueba la página pública, el acceso a `/admin` y `/panel`, y una tienda real en `/catalogo?tienda=tu-tienda`. Carga las fotos y productos del negocio desde su panel y verifica que el pedido abra el WhatsApp correcto.
5. Para usar un dominio personalizado, añade y verifica el dominio en Vercel y configúralo en la tienda con el mismo nombre. Vincula el dominio principal `ventasya.online` al proyecto si lo vas a usar para la página comercial.

Las tiendas nuevas empiezan con el catálogo vacío. Si una instalación previa ya contiene tiendas de prueba en Supabase, revísalas en el panel maestro antes del despliegue y suspende las que deban dejar de ser públicas.
