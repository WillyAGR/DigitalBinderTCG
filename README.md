# Digital TCG Binder

Tu colección de cartas Pokémon: cuántas tienes, en qué decks están, cuántas te quedan libres en la pila, listas y tags.
Next.js 16 + Tailwind 4 + Prisma 7 + PostgreSQL (la misma base técnica que Cartón Fino).

## Primera vez

Usa el PostgreSQL local y el usuario `tienda` que ya creaste para Cartón Fino, con otra base: `binder`.

```powershell
npm install
npm run db:migrate      # crea la base "binder" si no existe y sus tablas
npm run dev             # http://localhost:3000
```

Crea las cuentas desde la terminal (el registro por la web está apagado):

```powershell
npm run user:create -- william "William"              # pide la contraseña sin mostrarla
npm run user:create -- leo "Leo" --generar            # inventa una al azar y la imprime
```

El mismo comando con un usuario que ya existe le cambia la contraseña y cierra sus sesiones. Cada quien puede cambiar la suya en **Mi cuenta**.

## Día a día

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo con recarga automática |
| `npm run db:studio` | Ver y editar la base de datos en el navegador |
| `npm run db:migrate -- --name <cambio>` | Después de editar `prisma/schema.prisma` |
| `npm run user:create -- usuario "Nombre"` | Crea una cuenta o le cambia la contraseña (`--generar` para una al azar) |
| `npm run lint` / `npm run typecheck` / `npm run build` | Revisar el código / compilar |

Si Cartón Fino ya está corriendo en el puerto 3000: `npm run dev -- -p 3001`.

## Qué hace

- **Cuentas**: se entra con usuario y contraseña. No hay roles: cada usuario ve y cambia solo lo suyo. El registro por la web está apagado (`/registro` da 404); se abre con `REGISTRO_ABIERTO=true`.
- **Agregar cartas** (`/agregar`): salen todas las coincidencias del catálogo, de 30 en 30, con un botón "Cargar más". Se buscan en TCGdex, en español o en inglés. Del catálogo salen el nombre, el set, el tipo y la imagen. Al guardar puedes:
  - sumar copias a tu colección,
  - meterla en un deck,
  - agregarla a una lista.

  Con 0 copias la mandas a un deck o a una lista sin tenerla.
- **Colección** (`/coleccion`):
  - Filtros por tipo: Pokémon, Entrenadores, Objetos, Partidarios (Supporters), Estadios, Equipables (Herramientas), Energías especiales y Energías básicas.
  - Filtros por tag, idioma y estado: las que tengo, en la pila, en decks y me faltan.
  - Botones + y − en cada carta.
- **La pila**: por cada carta se muestran estos números.
  - **Tienes**: las copias en tu colección.
  - **En decks**: la suma de esa carta en todos tus decks.
  - **Pila**: tienes − en decks. Son las libres.
  - **Faltan**: lo que tus decks piden y no tienes.
- **Precios**: cada carta guarda su precio de referencia por copia.
  - En dólares: el precio de mercado de TCGplayer de la versión base (normal, o holo si no hay normal).
  - En euros: el de Cardmarket, que se muestra si no hay precio en dólares.
  - Con eso se calcula:
    - el valor de la colección,
    - lo que cuesta completar tus decks,
    - el valor de cada deck y de cada lista.
  - Las copias sin precio en dólares no suman y se avisa cuántas son.
  - El precio se refresca solo al agregar una carta si tiene más de un día, y al buscarla en el catálogo. El botón **Actualizar precios** (en la colección y en cada deck) pide de nuevo los que tengan más de una hora.
- **Ficha de carta** (`/carta/[id]`): cantidad, notas, tags (poner, quitar o crear), y en qué decks y listas está.
- **Decks** (`/decks`): contador sobre 60 y cartas agrupadas por tipo. Cada carta muestra:
  - ✓ si la tienes,
  - **Compartida** si la tienes pero está puesta en otro deck,
  - **Faltan N** si no tienes suficientes.

  Se agregan cartas buscando en tu colección. Al borrar un deck, sus cartas vuelven a la pila.
- **Listas** (`/listas`): libres ("quiero conseguir", "para cambiar"…), con cantidad por carta y aviso de si la tienes.
- **Tags** (`/tags`): crear, renombrar, cambiar color, borrar; cada tag lleva a la colección filtrada.

## Estructura

- `prisma/schema.prisma`: User, Session, Card (caché del catálogo, común a todos), CollectionItem, Tag, CollectionTag, CardList, ListItem, Deck, DeckCard.
- `src/app/(auth)`: login y registro, con sus acciones.
- `src/app/(app)`: la app (pide sesión); `src/app/(app)/actions.ts` tiene todas las acciones de la app.
- `src/lib/card-lookup.ts`: búsqueda en TCGdex (español e inglés), y el tipo de cada carta.
- `src/lib/binder.ts`: cálculo de la pila y guardado de cartas del catálogo.
- `src/lib/card-kinds.ts`: nombres de los tipos y filtros; `src/lib/tags.ts`: colores de tags.
- `src/proxy.ts`: sin cookie de sesión, manda al login. La sesión se valida de verdad en el layout y en cada acción.

## Publicarlo en internet (Vercel + Neon, gratis)

Para 4 personas alcanza con los planes gratuitos: **Neon** para la base de datos y **Vercel** para la app.

1. **Base de datos (Neon)**: crea una cuenta en https://neon.tech, un proyecto en la región más cercana a Vercel (p. ej. *AWS us-east-1*), y copia la *connection string* (la que dice `sslmode=require`).
2. **Crear las tablas en Neon** (desde esta carpeta, en PowerShell):
   ```powershell
   $env:DATABASE_URL="postgresql://…neon.tech/neondb?sslmode=require"
   npx prisma migrate deploy
   ```
3. **Crear las 4 cuentas en Neon** (en esa misma terminal, con la variable puesta). Las de tu PC no se copian, son otra base:
   ```powershell
   npm run user:create -- william "William" --generar
   npm run user:create -- adrian "Adrian" --generar
   npm run user:create -- allan "Allan" --generar
   npm run user:create -- leo "Leo" --generar
   ```
   Cierra esa terminal después, para no tocar Neon sin querer.
4. **Subir el código a GitHub** en un repositorio **privado**. `.env` no se sube: está en `.gitignore`.
   ```powershell
   git init; git add .; git commit -m "Digital TCG Binder"
   gh repo create digital-tcg-binder --private --source . --push
   ```
5. **Vercel**: entra con tu GitHub en https://vercel.com, *Add New → Project*, elige el repositorio. En *Environment Variables* pon `DATABASE_URL` (la de Neon). **No** pongas `REGISTRO_ABIERTO`. Dale *Deploy*.
6. Te queda una dirección tipo `https://digital-tcg-binder.vercel.app`. Pásales la dirección, su usuario y su contraseña; que cada uno la cambie en **Mi cuenta**.

Cada `git push` vuelve a publicar la app. Si cambias `prisma/schema.prisma`, crea la migración en tu PC (`npm run db:migrate`) y antes de publicar corre el paso 2 otra vez (`migrate deploy` contra Neon).

Para agregar a alguien más: el paso 3 con su usuario. Para cambiarle la contraseña: el mismo comando.

## Seguridad

Contraseñas con argon2. En la base solo se guarda el hash del token de sesión, que dura 30 días. Login: máximo 5 intentos por usuario y 20 por IP cada 15 minutos; el contador está en la base (tabla `RateLimit`), así que vale para todas las instancias de Vercel. Toda consulta pasa por Prisma con parámetros (no hay SQL armado a mano, así que no hay inyección SQL). En producción van encabezados de seguridad (CSP, HSTS, sin iframes): ver `next.config.ts`. Cada acción comprueba la sesión y solo toca filas del usuario.

## Notas

- La misma carta en español y en inglés son cartas distintas: un deck con la versión en inglés no descuenta la de español.
- No se guarda acabado (holo, reverse) ni condición por copia, así que el precio es el de la versión base. Se puede agregar si hace falta.
- Los precios de cartas en español son los de la misma carta en TCGplayer y Cardmarket (la impresión en inglés): son una referencia, no el precio local.
- TCGdex a veces responde "no available server"; la búsqueda reintenta, pero si sigue caído, vuelve a intentar en un rato.
- Las cartas en inglés guardadas antes con pokemontcg.io se pasan a TCGdex con `npm run cards:en-tcgdex` (ver `scripts/migrate-en-tcgdex.ts`).
- Búsqueda: se baja una vez el índice completo de TCGdex de cada idioma (~2 MB, guardado 12 horas en memoria) para buscar sin importar tildes y para encontrar una carta aunque escribas su nombre en el otro idioma. Las cartas en español sin imagen usan el arte en inglés.
- Temas de color: en **Mi cuenta**. Los colores están en `src/app/globals.css` (`[data-theme="…"]`) y repetidos en `src/lib/themes.ts` (para las muestras y la imagen para compartir).
- Imagen "Ando buscando" de una lista: `/listas/[id]/compartir`. Solo salen las copias que te faltan. Usa la fuente Nunito (licencia OFL), en `assets/fonts`.
- Importar lista (`/importar`): lee listas exportadas de Pokémon TCG Live ("4 Ultra Ball MEG 131") y las mete a la colección o a un deck. Los códigos de set (MEG, PFL, SVI…) se traducen a TCGdex con `src/lib/set-codes.ts`; cuando salga un set nuevo, corre `npm run sets:codes` para actualizarlo (si no, esas cartas se buscan por nombre y número).
