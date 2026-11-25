# ENTRENAR-T | ERP Deportivo Integral Multi-Sede

Plataforma ERP integral diseñada para la gestión operativa, administrativa, laboral y fiscal de **ENTRENAR-T** a través de sus **5 sedes / líneas de servicio** y **11 servicios especializados**.

---

## Arquitectura General

- **Backend**: Node.js + Express 4 + TypeScript 5 + Prisma 6 (`PostgreSQL 16`) + Zod + JWT (Access 15m / Refresh 7d con rotación SHA-256) + `bcryptjs`.
- **Frontend**: React + Vite + TypeScript + Tailwind CSS v3.4 + componentes accesibles estilo shadcn/ui + PWA (`manifest.webmanifest`) + Modo Vista Previa offline transparente.
- **Cumplimiento Normativo Español**:
  - **ITSS (Registro Horario Laboral)**: inmutabilidad estricta en `TimeEntry` y `TimeEntryRectification` (sin `updatedAt` ni `deletedAt`), encadenamiento `integrityHash`, y rol `INSPECTOR_LABORAL` de solo lectura estrictamente aislado.
  - **VERI\*FACTU (RD 1007/2023)**: encadenamiento SHA-256 en `Invoice` (`verifactuPrevHash` -> `verifactuHash`), registro inmutable `FiscalEventLog`, payload QR tributario y prohibición de borrado (`Invoice` sin `deletedAt`).
  - **RGPD Art. 9 y Menores**: separación de datos médicos protegidos y relación recursiva tutor legal -> menor en `ClientProfile`.

---

## Requisitos del Entorno

- **Node.js** `>= 20.x` (probado con v24)
- **Docker Desktop** (opcional para PostgreSQL 16 local)
- **Windows PowerShell**: usar siempre `npm.cmd` y `npx.cmd` si la `ExecutionPolicy` bloquea scripts `.ps1`.

---

## Arranque Rápido

### 1. Base de datos PostgreSQL (Docker)

```powershell
Copy-Item .env.example .env
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
docker compose up -d
```

### 2. Instalación de dependencias

```powershell
npm.cmd --prefix backend install
npm.cmd --prefix frontend install
```

### 3. Prisma: validar, generar, migrar y cargar datos semilla

```powershell
npm.cmd run prisma:validate
npm.cmd run prisma:generate
npx.cmd --prefix backend prisma migrate dev --name init
npm.cmd run prisma:seed
```

### 4. Desarrollo y Verificación

```powershell
# Levantar API (puerto 4000)
npm.cmd run dev:api

# Levantar Frontend (puerto 5173) en otra terminal
npm.cmd run dev:web

# Typecheck, build y tests
npm.cmd --prefix backend run typecheck
npm.cmd run test
npm.cmd --prefix frontend run typecheck
npm.cmd run build
```

> **Nota**: Si PostgreSQL no está levantado al abrir el frontend, la aplicación activa automáticamente el **Modo Vista Previa (Sin BD conectada)** usando `demoSeed.ts` para explorar los 5 roles, sedes, servicios y la paleta rápida `Ctrl+K` / `Cmd+K`.

---

## Credenciales Demo RBAC

Contraseña común para todos los usuarios demo: **`EntrenarT2026!`**

| Rol RBAC | Email | Alcance principal |
|---|---|---|
| `SUPER_ADMIN` | `direccion@entrenar-t.es` | Control total multi-sede, usuarios, fiscalidad y RRHH |
| `ADMIN_RECEPCION` | `recepcion@entrenar-t.es` | Gestión operativa de sedes, servicios, altas y reservas |
| `TRABAJADOR` | `monitor@entrenar-t.es` | Fichaje propio, clases asignadas y portal RRHH |
| `CLIENTE` | `cliente@entrenar-t.es` | Inscripciones, reservas, bonos y facturas propias |
| `INSPECTOR_LABORAL` | `inspector@itss.gob.es` | Solo lectura en `/api/v1/hr/inspection/**` (ITSS) |

---

## Sedes y Servicios Seeded (5 Sedes / 11 Servicios)

1. **Centro de Entrenamiento Dirigido ENTRENAR-T** (`#F97316`): Entrenamientos Grupales, Entrenamientos Individuales.
2. **Lugar Variable** (`#EAB308`): Preparación específica de superación de pruebas físicas de acceso (oposiciones).
3. **Piscina Climatizada Municipal "Los Planos"** (`#0EA5E9`): Cursos de Natación para Niños, Cursos de Natación para Adultos, Actividad Acuática para Bebés (18-36 meses), Clases Particulares de Natación, Sesiones de Estimulación Acuática con Poblaciones Especiales.
4. **Centro Cultural San Julián** (`#10B981`): Actividad Grupal Dirigida / Gimnasia de Mantenimiento, Actividad Grupal Dirigida / Pilates.
5. **Servicios Ocasionales / Institucionales** (`#8B5CF6`): Eventos Deportivos y prestación de servicios ocasionales para entidades, asociaciones, centros e instituciones.

---

## Mapa de Fases 1–5

| Fase | Alcance | Estado |
|---|---|---|
| **Fase 1** | Núcleo Auth/JWT/RBAC, Esquema Prisma completo (6 módulos), Catálogo Multi-Sede (5 sedes / 11 servicios), Shell UI + Command Palette (`Ctrl+K`) + Tests RBAC y VERI\*FACTU | Implementado |
| **Fase 2** | Formularios públicos dinámicos (`/f/:slug`), QR, Pipeline Kanban de demandas (`DemandSubmission`) y notificaciones multicanal | Preparado en esquema y rutas base |
| **Fase 3** | CRM Deportivo (tutores/menores, RGPD médico, firma canvas/papel), cuotas, bonos con congelación, control de accesos QR, calendario y listas de espera | Preparado en esquema y rutas base |
| **Fase 4** | Portal RRHH, Convenio Colectivo 2026, fichaje inmutable ITSS, flujo de rectificación append-only, vacaciones y alertas (Delitos Sexuales / Socorrismo) | Preparado en esquema y rutas base |
| **Fase 5** | Facturación VERI\*FACTU RD 1007/2023 completa (ordinaria, simplificada, rectificativa, presupuestos), pagos, remesas SEPA XML y gastos por sede | Preparado en esquema, hash puro y rutas base |
