# Arquitectura del Sistema — ENTRENAR-T ERP Deportivo Integral

## 1. Arquitectura Modular por Dominios

El sistema adopta una arquitectura **Monolito Modular por Dominios** en Node.js/TypeScript respaldada por PostgreSQL 16 y Prisma 6, diseñada para evolucionar por fases sin acoplamiento entre módulos de negocio:

```mermaid
flowchart TB
  subgraph FE["Frontend PWA (React + Vite + Tailwind v3.4)"]
    UI["AppLayout + CommandPalette (Ctrl+K)"]
    Demo["Modo Vista Previa (demoSeed.ts)"]
    ApiClient["API Client (JWT + Auto-Refresh 401)"]
  end

  subgraph MW["Capas Transversales Backend (Express 4 + Zod)"]
    Security["Helmet + CORS + RateLimit"]
    AuthMW["authenticateJWT"]
    RbacMW["requireRoles + enforceInspectorReadOnly"]
    AuditMW["AuditLog Inmutable"]
  end

  subgraph MODS["Módulos de Dominio (/api/v1)"]
    M0["auth (Login, Refresh SHA-256, Users)"]
    M1["venues & services & forms (Multi-Sede + Demandas)"]
    M2["clients (CRM, Menores/Tutores, Docs, Cuotas/Bonos)"]
    M3["bookings (Grupos, Sesiones, Lista de Espera)"]
    M4["hr (Convenio, Fichaje ITSS, Rectificaciones, Alertas)"]
    M5["billing (Facturación VERI*FACTU, Pagos, SEPA, Gastos)"]
  end

  DB[("PostgreSQL 16 + Prisma 6")]

  FE --> Security --> AuthMW --> RbacMW --> MODS
  MODS --> AuditMW
  MODS --> DB
```

---

## 2. Diagrama Entidad-Relación Simplificado (ER)

```mermaid
erDiagram
  User ||--o{ RefreshToken : "emite"
  User ||--o| ClientProfile : "perfil cliente"
  User ||--o| EmployeeProfile : "perfil trabajador"
  User ||--o{ AuditLog : "registra"

  Venue ||--o{ Service : "ofrece"
  Venue ||--o{ ClassSession : "aloja"
  Service ||--o{ FormTemplate : "define"
  Service ||--o{ DemandSubmission : "recibe"
  DemandSubmission ||--o{ DemandStatusHistory : "traza"

  ClientProfile ||--o{ ClientProfile : "tutor de (guardianId)"
  ClientProfile ||--o{ ClientDocument : "aporta"
  ClientProfile ||--o{ ClientMembership : "contrata"
  MembershipPlan ||--o{ ClientMembership : "instancia"
  ClientMembership ||--o{ Booking : "consume"
  ClassSession ||--o{ Booking : "reserva"

  CollectiveAgreement ||--o{ PublicHoliday : "incluye"
  CollectiveAgreement ||--o{ EmployeeProfile : "aplica"
  EmployeeProfile ||--o{ TimeEntry : "ficha (inmutable)"
  TimeEntry ||--o{ TimeEntryRectification : "rectifica (append-only)"
  EmployeeProfile ||--o{ LeaveRequest : "solicita"
  EmployeeProfile ||--o{ HRAlert : "genera"

  InvoiceSeries ||--o{ Invoice : "numera"
  Invoice ||--o{ InvoiceLine : "detalla"
  Invoice ||--o{ FiscalEventLog : "audita (inmutable)"
  Invoice ||--o{ Payment : "cobra"
  SepaRemittance ||--o{ Payment : "agrupa"
  Supplier ||--o{ Expense : "factura"
```

---

## 3. Matriz RBAC de 5 Roles

| Dominio / Capacidad | `SUPER_ADMIN` | `ADMIN_RECEPCION` | `TRABAJADOR` | `CLIENTE` | `INSPECTOR_LABORAL` |
|---|---|---|---|---|---|
| **Auth (`/auth/me`, `/refresh`, `/logout`)** | Sí | Sí | Sí | Sí | Sí |
| **Gestión de Usuarios (`POST /auth/users`)** | Sí | No | No | No | No |
| **Sedes y Servicios (Lectura)** | Sí | Sí | Sí | Sí (activos) | **Bloqueado (403)** |
| **Sedes y Servicios (Crear/Editar/Soft-Delete)** | Sí | Sí | No | No | **Bloqueado (403)** |
| **Formularios y Demandas** | Total | Total | Consulta asignada | Propias | **Bloqueado (403)** |
| **CRM Clientes y Docs Médicos RGPD** | Total | Operativo | Solo asistencia grupo | Solo propio perfil | **Bloqueado (403)** |
| **Fichaje Horario y RRHH** | Total | Consulta / Gestión operativa | Fichaje y ausencias propias | No | **Solo lectura en `/hr/inspection/**`** |
| **Facturación VERI\*FACTU y Gastos** | Total | Emisión y cobros | No | Solo sus facturas | **Bloqueado (403)** |
| **Métodos HTTP permitidos** | Todos | Todos | Según recurso | Según recurso | **Exclusivamente `GET`, `HEAD`, `OPTIONS`** |

---

## 4. Diseño de Cumplimiento ITSS (Registro Horario Laboral)

Para dar cumplimiento al Real Decreto-ley 8/2019 y los criterios de la Inspección de Trabajo y Seguridad Social (ITSS):

1. **Inmutabilidad física del esquema**:
   - `TimeEntry` y `TimeEntryRectification` carecen deliberadamente de columnas `updatedAt` y `deletedAt`. No existe borrado físico ni lógico desde la aplicación.
2. **Sellado temporal en servidor y trazabilidad**:
   - `serverTimestamp` se asigna exclusivamente en el servidor (`@default(now())`), junto con `ipAddress`, `userAgent` y geolocalización opcional (`latitude`, `longitude`).
3. **Encadenamiento criptográfico (`integrityHash`)**:
   - Cada `TimeEntry` enlaza con `prevEntryHash` y calcula su `integrityHash` único para detectar cualquier alteración directa en base de datos.
4. **Correcciones append-only**:
   - Si un trabajador olvida fichar o comete un error, nunca se sobrescribe el registro original: se crea una entrada en `TimeEntryRectification` referenciando `originalEntryId`, con motivo y flujo de aprobación (`PENDING` -> `APPROVED` / `REJECTED`).
5. **Aislamiento estricto del `INSPECTOR_LABORAL`**:
   - El middleware `enforceInspectorReadOnly` intercepta cualquier petición del rol `INSPECTOR_LABORAL` antes de los controladores:
     - Rechaza con `403 Forbidden` todo método distinto de `GET`, `HEAD` u `OPTIONS`.
     - Restringe el acceso exclusivamente a `/api/v1/health`, `/api/v1/auth/(me|refresh|logout)` y `/api/v1/hr/inspection/**`.

---

## 5. Diseño de Cumplimiento VERI*FACTU (RD 1007/2023)

1. **No eliminabilidad de registros de facturación**:
   - El modelo `Invoice` carece de `deletedAt`. Una factura emitida (`ISSUED`) nunca se borra ni se edita en sus importes; las correcciones se emiten mediante factura rectificativa (`InvoiceType.RECTIFICATIVA` enlazada vía `rectifiedInvoiceId`).
2. **Series diferenciadas y correlatividad estricta**:
   - `InvoiceSeries` (`F2026`, `FS2026`, `R2026`, `P2026`) garantiza secuencia única mediante `@@unique([seriesId, sequenceNumber])`.
3. **Encadenamiento SHA-256 determinista**:
   - `verifactuPrevHash`: hash SHA-256 de la factura inmediatamente anterior en la cadena fiscal (o cadena vacía/génesis en la primera factura).
   - `verifactuHash`: huella SHA-256 calculada sobre NIF emisor, número de factura, fecha/hora ISO (`verifactuTimestamp`), tipo de factura, cuota total, importe total y `verifactuPrevHash`, conforme a la especificación técnica del RD 1007/2023.
4. **QR Tributario y Log de Eventos Fiscales**:
   - `verifactuQrPayload` almacena la URL oficial de cotejo AEAT con NIF, serie/número, fecha e importe.
   - `FiscalEventLog` (inmutable: sin `updatedAt` ni `deletedAt`) registra cada emisión, rectificación o remisión AEAT con su propio `eventHash` encadenado.
