import { createHash } from 'node:crypto';
import {
  PrismaClient,
  Role,
  VenueType,
  ClientType,
  DemandStatus,
  DocumentStatus,
  MembershipType,
  MembershipStatus,
  BookingStatus,
  TimeEntryType,
  TimeEntryMethod,
  RectificationStatus,
  LeaveType,
  LeaveStatus,
  HRAlertType,
  HRAlertSeverity,
  InvoiceType,
  InvoiceStatus,
  PaymentMethod,
  PaymentStatus,
  ExpenseCategory,
  HolidayScope,
  NotificationChannel,
  NotificationTrigger,
} from '@prisma/client';
import bcrypt from 'bcryptjs';
import { buildVerifactuQrUrl, computeVerifactuHash } from '../src/shared/verifactu';

const prisma = new PrismaClient();

async function main() {
  console.log('Iniciando seed idempotente de ENTRENAR-T ERP...');

  // 1. Sedes (5 Sedes exactas)
  const venuesData = [
    {
      code: 'ENTRENAR_T',
      name: 'Centro de Entrenamiento Dirigido ENTRENAR-T',
      slug: 'entrenar-t',
      type: VenueType.TRAINING_CENTER,
      colorHex: '#F97316',
      address: 'C/ Principal 14',
      city: 'Teruel',
      description: 'Sede central de entrenamiento funcional, fuerza y readaptación.',
      businessRules: {
        requiresQrAccess: true,
        defaultCancellationHours: 12,
        allowsMembershipFreeze: true,
      },
      publicFormSlug: 'entrenar-t',
      sortOrder: 1,
    },
    {
      code: 'LUGAR_VARIABLE',
      name: 'Lugar Variable',
      slug: 'lugar-variable',
      type: VenueType.VARIABLE_LOCATION,
      colorHex: '#EAB308',
      address: 'Pistas de Atletismo / Circuitos Exteriores',
      city: 'Teruel',
      description: 'Entrenamientos específicos de campo, pista y pruebas físicas de acceso.',
      businessRules: {
        requiresQrAccess: false,
        tracksLocationPerSession: true,
        defaultCancellationHours: 24,
      },
      publicFormSlug: 'lugar-variable',
      sortOrder: 2,
    },
    {
      code: 'PISCINA_LOS_PLANOS',
      name: 'Piscina Climatizada Municipal "Los Planos"',
      slug: 'piscina-los-planos',
      type: VenueType.MUNICIPAL_POOL,
      colorHex: '#0EA5E9',
      address: 'Av. Los Planos s/n',
      city: 'Teruel',
      description: 'Actividades acuáticas infantiles, adultos, bebés y estimulación especial.',
      businessRules: {
        requiresLifeguardLicenseForStaff: true,
        requiresSexOffenderCertForMinors: true,
        maxRatioBabies: 8,
        defaultCancellationHours: 24,
      },
      publicFormSlug: 'piscina-los-planos',
      sortOrder: 3,
    },
    {
      code: 'SAN_JULIAN',
      name: 'Centro Cultural San Julián',
      slug: 'centro-cultural-san-julian',
      type: VenueType.CULTURAL_CENTER,
      colorHex: '#10B981',
      address: 'Bario San Julián, Plaza Mayor 2',
      city: 'Teruel',
      description: 'Actividades grupales dirigidas de mantenimiento y Pilates en sala polivalente.',
      businessRules: {
        requiresQrAccess: false,
        defaultCancellationHours: 12,
      },
      publicFormSlug: 'centro-cultural-san-julian',
      sortOrder: 4,
    },
    {
      code: 'OCASIONALES',
      name: 'Servicios Ocasionales / Institucionales',
      slug: 'servicios-ocasionales-institucionales',
      type: VenueType.INSTITUTIONAL_EXTERNAL,
      colorHex: '#8B5CF6',
      address: 'Desplazamiento a entidades e instituciones',
      city: 'Teruel y provincia',
      description: 'Eventos deportivos, jornadas escolares y prestación de servicios para entidades.',
      businessRules: {
        requiresQuoteBeforeInvoice: true,
        supportsInstitutionalCif: true,
        defaultCancellationHours: 72,
      },
      publicFormSlug: 'servicios-ocasionales',
      sortOrder: 5,
    },
  ];

  const venueByCode: Record<string, string> = {};
  for (const v of venuesData) {
    const venue = await prisma.venue.upsert({
      where: { code: v.code },
      update: {
        name: v.name,
        slug: v.slug,
        type: v.type,
        colorHex: v.colorHex,
        address: v.address,
        city: v.city,
        description: v.description,
        businessRules: v.businessRules,
        publicFormSlug: v.publicFormSlug,
        sortOrder: v.sortOrder,
        isActive: true,
        deletedAt: null,
      },
      create: v,
    });
    venueByCode[v.code] = venue.id;
  }

  // 2. Servicios (11 Servicios exactos)
  const servicesData = [
    // ENTRENAR_T
    {
      venueCode: 'ENTRENAR_T',
      code: 'ET_GRUPAL',
      name: 'Entrenamientos Grupales',
      slug: 'entrenar-t-grupales',
      description: 'Sesiones dirigidas de fuerza y acondicionamiento físico en grupos reducidos.',
      targetAudience: 'Adultos y jóvenes (+16)',
      defaultCapacity: 12,
      durationMinutes: 60,
      basePrice: 65.0,
      taxRate: 21.0,
      cancellationHours: 12,
      requiresMedicalInfo: false,
      requiresLegalGuardian: false,
      publicFormSlug: 'entrenar-t-grupales',
      sortOrder: 1,
    },
    {
      venueCode: 'ENTRENAR_T',
      code: 'ET_INDIVIDUAL',
      name: 'Entrenamientos Individuales',
      slug: 'entrenar-t-individuales',
      description: 'Entrenamiento personal 1:1 o dúo adaptado a objetivos de salud o rendimiento.',
      targetAudience: 'Personalizado',
      defaultCapacity: 2,
      durationMinutes: 60,
      basePrice: 45.0,
      taxRate: 21.0,
      cancellationHours: 24,
      requiresMedicalInfo: false,
      requiresLegalGuardian: false,
      publicFormSlug: 'entrenar-t-individuales',
      sortOrder: 2,
    },
    // LUGAR_VARIABLE
    {
      venueCode: 'LUGAR_VARIABLE',
      code: 'LV_OPOSICIONES',
      name: 'Preparación específica de superación de pruebas físicas de acceso (oposiciones)',
      slug: 'oposiciones-pruebas-fisicas',
      description: 'Planificación, técnica de carrera, circuitos de agilidad y simulacros oficiales.',
      targetAudience: 'Opositores (CNP, Guardia Civil, Bomberos, Educación Física)',
      defaultCapacity: 15,
      durationMinutes: 75,
      basePrice: 80.0,
      taxRate: 21.0,
      cancellationHours: 24,
      requiresMedicalInfo: false,
      requiresLegalGuardian: false,
      publicFormSlug: 'oposiciones-pruebas-fisicas',
      sortOrder: 3,
    },
    // PISCINA_LOS_PLANOS
    {
      venueCode: 'PISCINA_LOS_PLANOS',
      code: 'LP_NATACION_NINOS',
      name: 'Cursos de Natación para Niños',
      slug: 'los-planos-natacion-ninos',
      description: 'Aprendizaje y perfeccionamiento de estilos acuáticos por niveles de edad.',
      targetAudience: 'Niños y niñas (4-14 años)',
      defaultCapacity: 10,
      durationMinutes: 45,
      basePrice: 42.0,
      taxRate: 21.0,
      cancellationHours: 24,
      requiresMedicalInfo: false,
      requiresLegalGuardian: true,
      publicFormSlug: 'los-planos-natacion-ninos',
      sortOrder: 4,
    },
    {
      venueCode: 'PISCINA_LOS_PLANOS',
      code: 'LP_NATACION_ADULTOS',
      name: 'Cursos de Natación para Adultos',
      slug: 'los-planos-natacion-adultos',
      description: 'Iniciación, mejora técnica y natación saludable para adultos.',
      targetAudience: 'Adultos (+15 años)',
      defaultCapacity: 12,
      durationMinutes: 45,
      basePrice: 46.0,
      taxRate: 21.0,
      cancellationHours: 24,
      requiresMedicalInfo: false,
      requiresLegalGuardian: false,
      publicFormSlug: 'los-planos-natacion-adultos',
      sortOrder: 5,
    },
    {
      venueCode: 'PISCINA_LOS_PLANOS',
      code: 'LP_NATACION_BEBES',
      name: 'Actividad Acuática para Bebés (18-36 meses)',
      slug: 'los-planos-natacion-bebes',
      description: 'Familiarización acuática temprana acompañada por madre, padre o tutor en el vaso.',
      targetAudience: 'Bebés de 18 a 36 meses con adulto acompañante',
      defaultCapacity: 8,
      durationMinutes: 30,
      basePrice: 48.0,
      taxRate: 21.0,
      cancellationHours: 24,
      requiresMedicalInfo: false,
      requiresLegalGuardian: true,
      publicFormSlug: 'los-planos-natacion-bebes',
      sortOrder: 6,
    },
    {
      venueCode: 'PISCINA_LOS_PLANOS',
      code: 'LP_NATACION_PARTICULARES',
      name: 'Clases Particulares de Natación',
      slug: 'los-planos-natacion-particulares',
      description: 'Sesiones individuales de técnica acuática, pérdida de miedo al agua o triatlón.',
      targetAudience: 'Todas las edades',
      defaultCapacity: 1,
      durationMinutes: 45,
      basePrice: 38.0,
      taxRate: 21.0,
      cancellationHours: 24,
      requiresMedicalInfo: false,
      requiresLegalGuardian: false,
      publicFormSlug: 'los-planos-natacion-particulares',
      sortOrder: 7,
    },
    {
      venueCode: 'PISCINA_LOS_PLANOS',
      code: 'LP_POBLACIONES_ESPECIALES',
      name: 'Sesiones de Estimulación Acuática con Poblaciones Especiales',
      slug: 'los-planos-poblaciones-especiales',
      description: 'Intervención acuática adaptada para diversidad funcional, rehabilitación o necesidades especiales.',
      targetAudience: 'Personas con necesidades especiales (requiere valoración médica RGPD)',
      defaultCapacity: 4,
      durationMinutes: 45,
      basePrice: 52.0,
      taxRate: 21.0,
      cancellationHours: 24,
      requiresMedicalInfo: true,
      requiresLegalGuardian: false,
      publicFormSlug: 'los-planos-poblaciones-especiales',
      sortOrder: 8,
    },
    // SAN_JULIAN
    {
      venueCode: 'SAN_JULIAN',
      code: 'SJ_GIMNASIA',
      name: 'Actividad Grupal Dirigida / Gimnasia de Mantenimiento',
      slug: 'san-julian-gimnasia-mantenimiento',
      description: 'Movilidad articular, tonificación suave y salud postural para todas las edades.',
      targetAudience: 'Adultos y mayores activos',
      defaultCapacity: 20,
      durationMinutes: 55,
      basePrice: 32.0,
      taxRate: 21.0,
      cancellationHours: 12,
      requiresMedicalInfo: false,
      requiresLegalGuardian: false,
      publicFormSlug: 'san-julian-gimnasia-mantenimiento',
      sortOrder: 9,
    },
    {
      venueCode: 'SAN_JULIAN',
      code: 'SJ_PILATES',
      name: 'Actividad Grupal Dirigida / Pilates',
      slug: 'san-julian-pilates',
      description: 'Control del core, respiración, flexibilidad e higiene postural en colchoneta.',
      targetAudience: 'Jóvenes y adultos',
      defaultCapacity: 16,
      durationMinutes: 55,
      basePrice: 36.0,
      taxRate: 21.0,
      cancellationHours: 12,
      requiresMedicalInfo: false,
      requiresLegalGuardian: false,
      publicFormSlug: 'san-julian-pilates',
      sortOrder: 10,
    },
    // OCASIONALES
    {
      venueCode: 'OCASIONALES',
      code: 'OC_EVENTOS_INSTITUCIONALES',
      name: 'Eventos Deportivos y prestación de servicios ocasionales para entidades, asociaciones, centros e instituciones',
      slug: 'eventos-institucionales',
      description: 'Organización integral de eventos, torneos, campus, animaciones y servicios a medida.',
      targetAudience: 'Ayuntamientos, colegios, asociaciones y empresas',
      defaultCapacity: 100,
      durationMinutes: 180,
      basePrice: 350.0,
      taxRate: 21.0,
      cancellationHours: 72,
      requiresMedicalInfo: false,
      requiresLegalGuardian: false,
      publicFormSlug: 'eventos-institucionales',
      sortOrder: 11,
    },
  ];

  const serviceBySlug: Record<string, string> = {};
  for (const s of servicesData) {
    const venueId = venueByCode[s.venueCode];
    const service = await prisma.service.upsert({
      where: { code: s.code },
      update: {
        venueId,
        name: s.name,
        slug: s.slug,
        description: s.description,
        targetAudience: s.targetAudience,
        defaultCapacity: s.defaultCapacity,
        durationMinutes: s.durationMinutes,
        basePrice: s.basePrice,
        taxRate: s.taxRate,
        cancellationHours: s.cancellationHours,
        requiresMedicalInfo: s.requiresMedicalInfo,
        requiresLegalGuardian: s.requiresLegalGuardian,
        publicFormSlug: s.publicFormSlug,
        sortOrder: s.sortOrder,
        isActive: true,
        deletedAt: null,
      },
      create: {
        venueId,
        code: s.code,
        name: s.name,
        slug: s.slug,
        description: s.description,
        targetAudience: s.targetAudience,
        defaultCapacity: s.defaultCapacity,
        durationMinutes: s.durationMinutes,
        basePrice: s.basePrice,
        taxRate: s.taxRate,
        cancellationHours: s.cancellationHours,
        requiresMedicalInfo: s.requiresMedicalInfo,
        requiresLegalGuardian: s.requiresLegalGuardian,
        publicFormSlug: s.publicFormSlug,
        sortOrder: s.sortOrder,
      },
    });
    serviceBySlug[s.slug] = service.id;
  }

  // 3. Convenio Colectivo 2026 + Festivos 2026
  const agreement = await prisma.collectiveAgreement.upsert({
    where: { code: 'CONV_INST_DEP_2026' },
    update: {
      name: 'V Convenio Colectivo Estatal de Instalaciones Deportivas y Gimnasios (2026)',
      year: 2026,
      maxAnnualHours: 1752.0,
      maxWeeklyHours: 40.0,
      minDailyRestHours: 12.0,
      minWeeklyRestHours: 36.0,
      annualVacationDays: 30,
      personalDays: 2,
      overtimeWarningRatio: 0.85,
      rulesJson: {
        nightShiftStart: '22:00',
        nightShiftEnd: '06:00',
        maxOvertimeAnnualHours: 80,
        requiresDailyClockInOut: true,
        paidLeaveLimits: {
          VACACIONES: 30,
          ASUNTOS_PROPIOS: 2,
          HOSPITALIZACION: 5,
          DEFUNCION: 3,
          CONCILIACION_FAMILIAR: 4,
          PERMISO_RETRIBUIDO: 2,
          BAJA_MEDICA: 365,
          MATERNIDAD_PATERNIDAD: 112,
        },
      },
      isActive: true,
      deletedAt: null,
    },
    create: {
      code: 'CONV_INST_DEP_2026',
      name: 'V Convenio Colectivo Estatal de Instalaciones Deportivas y Gimnasios (2026)',
      year: 2026,
      maxAnnualHours: 1752.0,
      maxWeeklyHours: 40.0,
      minDailyRestHours: 12.0,
      minWeeklyRestHours: 36.0,
      annualVacationDays: 30,
      personalDays: 2,
      overtimeWarningRatio: 0.85,
      rulesJson: {
        nightShiftStart: '22:00',
        nightShiftEnd: '06:00',
        maxOvertimeAnnualHours: 80,
        requiresDailyClockInOut: true,
        paidLeaveLimits: {
          VACACIONES: 30,
          ASUNTOS_PROPIOS: 2,
          HOSPITALIZACION: 5,
          DEFUNCION: 3,
          CONCILIACION_FAMILIAR: 4,
          PERMISO_RETRIBUIDO: 2,
          BAJA_MEDICA: 365,
          MATERNIDAD_PATERNIDAD: 112,
        },
      },
    },
  });

  const holidays2026 = [
    { date: new Date('2026-01-01'), name: 'Año Nuevo', scope: HolidayScope.NATIONAL, regionCode: 'ES', city: null },
    { date: new Date('2026-01-06'), name: 'Epifanía del Señor', scope: HolidayScope.NATIONAL, regionCode: 'ES', city: null },
    { date: new Date('2026-04-02'), name: 'Jueves Santo', scope: HolidayScope.AUTONOMIC, regionCode: 'AR', city: null },
    { date: new Date('2026-04-03'), name: 'Viernes Santo', scope: HolidayScope.NATIONAL, regionCode: 'ES', city: null },
    { date: new Date('2026-04-23'), name: 'San Jorge (Día de Aragón)', scope: HolidayScope.AUTONOMIC, regionCode: 'AR', city: null },
    { date: new Date('2026-05-01'), name: 'Fiesta del Trabajo', scope: HolidayScope.NATIONAL, regionCode: 'ES', city: null },
    { date: new Date('2026-07-13'), name: 'Fiestas del Ángel (Vaquilla de Teruel)', scope: HolidayScope.LOCAL, regionCode: 'AR', city: 'Teruel' },
    { date: new Date('2026-08-15'), name: 'Asunción de la Virgen', scope: HolidayScope.NATIONAL, regionCode: 'ES', city: null },
    { date: new Date('2026-10-12'), name: 'Fiesta Nacional de España', scope: HolidayScope.NATIONAL, regionCode: 'ES', city: null },
    { date: new Date('2026-11-02'), name: 'Todos los Santos (trasladado)', scope: HolidayScope.NATIONAL, regionCode: 'ES', city: null },
    { date: new Date('2026-12-08'), name: 'Inmaculada Concepción', scope: HolidayScope.NATIONAL, regionCode: 'ES', city: null },
    { date: new Date('2026-12-25'), name: 'Natividad del Señor', scope: HolidayScope.NATIONAL, regionCode: 'ES', city: null },
  ];

  for (const h of holidays2026) {
    await prisma.publicHoliday.upsert({
      where: {
        date_scope_name: {
          date: h.date,
          scope: h.scope,
          name: h.name,
        },
      },
      update: {
        agreementId: agreement.id,
        regionCode: h.regionCode,
        city: h.city,
        year: 2026,
      },
      create: {
        agreementId: agreement.id,
        date: h.date,
        name: h.name,
        scope: h.scope,
        regionCode: h.regionCode,
        city: h.city,
        year: 2026,
      },
    });
  }

  // 4. Usuarios demo RBAC (5 roles exactos, contraseña común EntrenarT2026!)
  const passwordHash = await bcrypt.hash('EntrenarT2026!', 10);

  const demoUsers = [
    {
      email: 'direccion@entrenar-t.es',
      firstName: 'Laura',
      lastName: 'Martínez Dirección',
      phone: '+34 600 100 001',
      role: Role.SUPER_ADMIN,
    },
    {
      email: 'recepcion@entrenar-t.es',
      firstName: 'Carlos',
      lastName: 'Gómez Recepción',
      phone: '+34 600 100 002',
      role: Role.ADMIN_RECEPCION,
    },
    {
      email: 'monitor@entrenar-t.es',
      firstName: 'Sofía',
      lastName: 'Navarro Monitora',
      phone: '+34 600 100 003',
      role: Role.TRABAJADOR,
    },
    {
      email: 'monitor2@entrenar-t.es',
      firstName: 'David',
      lastName: 'Torres Monitor',
      phone: '+34 600 100 005',
      role: Role.TRABAJADOR,
    },
    {
      email: 'cliente@entrenar-t.es',
      firstName: 'Javier',
      lastName: 'Ruiz Cliente',
      phone: '+34 600 100 004',
      role: Role.CLIENTE,
    },
    {
      email: 'inspector@itss.gob.es',
      firstName: 'Elena',
      lastName: 'Vega Inspección ITSS',
      phone: '+34 978 000 100',
      role: Role.INSPECTOR_LABORAL,
    },
  ];

  const userByEmail: Record<string, string> = {};
  for (const u of demoUsers) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: {
        passwordHash,
        firstName: u.firstName,
        lastName: u.lastName,
        phone: u.phone,
        role: u.role,
        isActive: true,
        deletedAt: null,
      },
      create: {
        email: u.email,
        passwordHash,
        firstName: u.firstName,
        lastName: u.lastName,
        phone: u.phone,
        role: u.role,
      },
    });
    userByEmail[u.email] = user.id;
  }

  // Perfiles de empleado para monitor@entrenar-t.es y monitor2@entrenar-t.es
  const employeeMonitor1 = await prisma.employeeProfile.upsert({
    where: { userId: userByEmail['monitor@entrenar-t.es'] },
    update: {
      agreementId: agreement.id,
      primaryVenueId: venueByCode['PISCINA_LOS_PLANOS'],
      employeeCode: 'EMP-001',
      dniNie: '18456789A',
      jobTitle: 'Monitora Deportiva y Socorrista Acuática',
      contractType: 'INDEFINIDO_TIEMPO_COMPLETO',
      weeklyHours: 38.5,
      hireDate: new Date('2024-09-01'),
      isActive: true,
      deletedAt: null,
    },
    create: {
      userId: userByEmail['monitor@entrenar-t.es'],
      agreementId: agreement.id,
      primaryVenueId: venueByCode['PISCINA_LOS_PLANOS'],
      employeeCode: 'EMP-001',
      dniNie: '18456789A',
      jobTitle: 'Monitora Deportiva y Socorrista Acuática',
      contractType: 'INDEFINIDO_TIEMPO_COMPLETO',
      weeklyHours: 38.5,
      hireDate: new Date('2024-09-01'),
    },
  });

  const employeeMonitor2 = await prisma.employeeProfile.upsert({
    where: { userId: userByEmail['monitor2@entrenar-t.es'] },
    update: {
      agreementId: agreement.id,
      primaryVenueId: venueByCode['ENTRENAR_T'],
      employeeCode: 'EMP-002',
      dniNie: '18777888M',
      jobTitle: 'Preparador Físico (Oposiciones y Fuerza)',
      contractType: 'INDEFINIDO_TIEMPO_COMPLETO',
      weeklyHours: 38.5,
      hireDate: new Date('2025-01-15'),
      isActive: true,
      deletedAt: null,
    },
    create: {
      userId: userByEmail['monitor2@entrenar-t.es'],
      agreementId: agreement.id,
      primaryVenueId: venueByCode['ENTRENAR_T'],
      employeeCode: 'EMP-002',
      dniNie: '18777888M',
      jobTitle: 'Preparador Físico (Oposiciones y Fuerza)',
      contractType: 'INDEFINIDO_TIEMPO_COMPLETO',
      weeklyHours: 38.5,
      hireDate: new Date('2025-01-15'),
    },
  });

  // Perfil de cliente para cliente@entrenar-t.es
  await prisma.clientProfile.upsert({
    where: { userId: userByEmail['cliente@entrenar-t.es'] },
    update: {
      clientType: ClientType.INDIVIDUAL,
      firstName: 'Javier',
      lastName: 'Ruiz Cliente',
      dniNie: '18999111Z',
      email: 'cliente@entrenar-t.es',
      phone: '+34 600 100 004',
      city: 'Teruel',
      qrAccessToken: 'QR-ENTRENART-DEMO-CLIENTE-001',
      iban: 'ES6621000418401234567891',
      sepaMandateRef: 'SEPA-ENT-2026-0001',
      sepaMandateSignedAt: new Date('2026-01-05T10:00:00Z'),
      isActive: true,
      deletedAt: null,
    },
    create: {
      userId: userByEmail['cliente@entrenar-t.es'],
      clientType: ClientType.INDIVIDUAL,
      firstName: 'Javier',
      lastName: 'Ruiz Cliente',
      dniNie: '18999111Z',
      email: 'cliente@entrenar-t.es',
      phone: '+34 600 100 004',
      city: 'Teruel',
      qrAccessToken: 'QR-ENTRENART-DEMO-CLIENTE-001',
      iban: 'ES6621000418401234567891',
      sepaMandateRef: 'SEPA-ENT-2026-0001',
      sepaMandateSignedAt: new Date('2026-01-05T10:00:00Z'),
    },
  });

  // 5. Series de Facturación 2026 (4 series exactas)
  const invoiceSeriesData = [
    { code: 'F2026', name: 'Facturas Ordinarias 2026', invoiceType: InvoiceType.ORDINARIA, fiscalYear: 2026, prefix: 'F2026-' },
    { code: 'FS2026', name: 'Facturas Simplificadas 2026', invoiceType: InvoiceType.SIMPLIFICADA, fiscalYear: 2026, prefix: 'FS2026-' },
    { code: 'R2026', name: 'Facturas Rectificativas 2026', invoiceType: InvoiceType.RECTIFICATIVA, fiscalYear: 2026, prefix: 'R2026-' },
    { code: 'P2026', name: 'Presupuestos Institucionales 2026', invoiceType: InvoiceType.PRESUPUESTO, fiscalYear: 2026, prefix: 'P2026-' },
  ];

  for (const series of invoiceSeriesData) {
    await prisma.invoiceSeries.upsert({
      where: { code: series.code },
      update: {
        name: series.name,
        invoiceType: series.invoiceType,
        fiscalYear: series.fiscalYear,
        prefix: series.prefix,
        isActive: true,
      },
      create: series,
    });
  }

  // 6. Plantillas de Formulario Dinámico (4 servicios iniciales)
  const formTemplatesData = [
    {
      code: 'FORM_NATACION_NINOS',
      venueId: venueByCode['PISCINA_LOS_PLANOS'],
      serviceId: serviceBySlug['los-planos-natacion-ninos'],
      name: 'Inscripción Cursos de Natación para Niños',
      description: 'Formulario público con datos del menor, autorización del tutor legal y nivel acuático.',
      schemaJson: {
        requiresLegalGuardian: true,
        fields: [
          { name: 'childBirthDate', label: 'Fecha de nacimiento del menor', type: 'date', required: true },
          { name: 'swimmingLevel', label: 'Nivel acuático previo', type: 'select', options: ['Iniciación (sin flotabilidad)', 'Básico (se desplaza con material)', 'Medio (crol/espalda)', 'Perfeccionamiento'], required: true },
          { name: 'preferredSchedule', label: 'Franja horaria preferida', type: 'select', options: ['Lunes y Miércoles 17:15', 'Martes y Jueves 17:15', 'Sábados mañana'], required: true },
          { name: 'guardianName', label: 'Nombre completo del padre/madre/tutor legal', type: 'text', required: true },
          { name: 'guardianDni', label: 'DNI/NIE del tutor legal', type: 'text', required: true },
          { name: 'guardianConsent', label: 'Autorizo la participación del menor y el tratamiento de datos RGPD', type: 'checkbox', required: true },
        ],
      },
    },
    {
      code: 'FORM_OPOSICIONES',
      venueId: venueByCode['LUGAR_VARIABLE'],
      serviceId: serviceBySlug['oposiciones-pruebas-fisicas'],
      name: 'Evaluación Inicial Pruebas Físicas (Oposiciones)',
      description: 'Captación de perfil de oposición, convocatoria objetivo y marcas actuales.',
      schemaJson: {
        requiresLegalGuardian: false,
        fields: [
          { name: 'targetExam', label: 'Oposición objetivo', type: 'select', options: ['Policía Nacional', 'Guardia Civil', 'Bomberos', 'Policía Local', 'Magisterio / Secundaria EF', 'Otra'], required: true },
          { name: 'examDateEstimate', label: 'Fecha estimada de examen', type: 'text', required: false },
          { name: 'weeklyAvailability', label: 'Días disponibles por semana', type: 'number', required: true },
          { name: 'previousInjuries', label: 'Lesiones o molestias recientes a tener en cuenta', type: 'textarea', required: false },
        ],
      },
    },
    {
      code: 'FORM_POBLACIONES_ESPECIALES',
      venueId: venueByCode['PISCINA_LOS_PLANOS'],
      serviceId: serviceBySlug['los-planos-poblaciones-especiales'],
      name: 'Solicitud de Estimulación Acuática con Poblaciones Especiales',
      description: 'Formulario con consentimiento explícito RGPD Art. 9 para valoración médica y adaptación.',
      schemaJson: {
        requiresMedicalInfo: true,
        fields: [
          { name: 'supportNeeds', label: 'Tipo de apoyo o adaptación requerida en el agua', type: 'textarea', required: true },
          { name: 'medicalConditions', label: 'Información médica relevante (protegida RGPD Art. 9)', type: 'textarea', required: true, rgpdProtected: true },
          { name: 'requiresOneToOneSupport', label: '¿Requiere técnico de apoyo individual dentro del vaso?', type: 'select', options: ['Sí', 'No', 'A valorar en entrevista'], required: true },
          { name: 'rgpdMedicalConsent', label: 'Consiento expresamente el tratamiento de datos de salud para adaptar la actividad', type: 'checkbox', required: true },
        ],
      },
    },
    {
      code: 'FORM_EVENTOS_INSTITUCIONALES',
      venueId: venueByCode['OCASIONALES'],
      serviceId: serviceBySlug['eventos-institucionales'],
      name: 'Solicitud de Presupuesto — Eventos y Servicios Institucionales',
      description: 'Recogida de requisitos para ayuntamientos, centros educativos, asociaciones y empresas.',
      schemaJson: {
        requiresInstitutionData: true,
        fields: [
          { name: 'institutionName', label: 'Nombre de la entidad / institución', type: 'text', required: true },
          { name: 'institutionCif', label: 'CIF de la entidad', type: 'text', required: true },
          { name: 'eventDate', label: 'Fecha prevista del evento o inicio del servicio', type: 'date', required: true },
          { name: 'estimatedParticipants', label: 'Número aproximado de participantes', type: 'number', required: true },
          { name: 'eventLocation', label: 'Ubicación / municipio', type: 'text', required: true },
          { name: 'serviceScope', label: 'Descripción de necesidades y monitores solicitados', type: 'textarea', required: true },
        ],
      },
    },
  ];

  for (const tpl of formTemplatesData) {
    await prisma.formTemplate.upsert({
      where: { code: tpl.code },
      update: {
        venueId: tpl.venueId,
        serviceId: tpl.serviceId,
        name: tpl.name,
        description: tpl.description,
        schemaJson: tpl.schemaJson,
        isActive: true,
        deletedAt: null,
      },
      create: tpl,
    });
  }

  // 7. Planes de Membresía y Bonos (6 planes Fase 2)
  const membershipPlansData = [
    {
      code: 'PLAN_ET_MENSUAL',
      venueId: venueByCode['ENTRENAR_T'],
      serviceId: serviceBySlug['entrenar-t-grupales'],
      name: 'Cuota Mensual ENTRENAR-T',
      description: 'Acceso mensual a entrenamientos grupales dirigidos en sede ENTRENAR-T.',
      type: MembershipType.CUOTA_MENSUAL,
      price: 65.0,
      taxRate: 21.0,
      durationDays: 30,
      sessionCredits: null,
      allowsFreeze: true,
    },
    {
      code: 'BONO_ET_10_INDIV',
      venueId: venueByCode['ENTRENAR_T'],
      serviceId: serviceBySlug['entrenar-t-individuales'],
      name: 'Bono 10 Sesiones Individuales',
      description: 'Bono de 10 sesiones de entrenamiento personal válido durante 6 meses.',
      type: MembershipType.BONO_SESIONES,
      price: 390.0,
      taxRate: 21.0,
      durationDays: 180,
      sessionCredits: 10,
      allowsFreeze: true,
    },
    {
      code: 'CURSO_LP_NINOS_TRIM',
      venueId: venueByCode['PISCINA_LOS_PLANOS'],
      serviceId: serviceBySlug['los-planos-natacion-ninos'],
      name: 'Curso Trimestral Natación Niños',
      description: 'Inscripción trimestral (2 días/semana) en Piscina Municipal Los Planos.',
      type: MembershipType.CURSO_TEMPORADA,
      price: 115.0,
      taxRate: 21.0,
      durationDays: 90,
      sessionCredits: null,
      allowsFreeze: false,
    },
    {
      code: 'BONO_LP_5_PARTICULAR',
      venueId: venueByCode['PISCINA_LOS_PLANOS'],
      serviceId: serviceBySlug['los-planos-natacion-particulares'],
      name: 'Bono 5 Clases Particulares Natación',
      description: 'Pack de 5 clases individuales de técnica acuática o iniciación.',
      type: MembershipType.BONO_SESIONES,
      price: 175.0,
      taxRate: 21.0,
      durationDays: 120,
      sessionCredits: 5,
      allowsFreeze: true,
    },
    {
      code: 'PLAN_SJ_PILATES_MENSUAL',
      venueId: venueByCode['SAN_JULIAN'],
      serviceId: serviceBySlug['san-julian-pilates'],
      name: 'Cuota Mensual Pilates San Julián',
      description: '2 sesiones semanales de Pilates suelo en Centro Cultural San Julián.',
      type: MembershipType.CUOTA_MENSUAL,
      price: 36.0,
      taxRate: 21.0,
      durationDays: 30,
      sessionCredits: null,
      allowsFreeze: true,
    },
    {
      code: 'PLAN_LV_OPOSICIONES_MENSUAL',
      venueId: venueByCode['LUGAR_VARIABLE'],
      serviceId: serviceBySlug['oposiciones-pruebas-fisicas'],
      name: 'Plan Mensual Oposiciones',
      description: 'Preparación específica física con simulacros cronometrados mensuales.',
      type: MembershipType.CUOTA_MENSUAL,
      price: 80.0,
      taxRate: 21.0,
      durationDays: 30,
      sessionCredits: null,
      allowsFreeze: true,
    },
  ];

  const planByCode: Record<string, string> = {};
  for (const plan of membershipPlansData) {
    const savedPlan = await prisma.membershipPlan.upsert({
      where: { code: plan.code },
      update: {
        venueId: plan.venueId,
        serviceId: plan.serviceId,
        name: plan.name,
        description: plan.description,
        type: plan.type,
        price: plan.price,
        taxRate: plan.taxRate,
        durationDays: plan.durationDays,
        sessionCredits: plan.sessionCredits,
        allowsFreeze: plan.allowsFreeze,
        isActive: true,
        deletedAt: null,
      },
      create: plan,
    });
    planByCode[plan.code] = savedPlan.id;
  }

  // 8. Plantillas de notificación por servicio y disparador (EMAIL + WHATSAPP)
  const notificationTemplatesData = [
    {
      serviceId: serviceBySlug['los-planos-natacion-ninos'],
      trigger: NotificationTrigger.DEMAND_RECEIVED,
      channel: NotificationChannel.EMAIL,
      subject: 'Solicitud recibida — {{serviceName}} | ENTRENAR-T',
      bodyTemplate:
        'Hola {{applicantFirstName}}, hemos recibido tu solicitud para {{serviceName}} en {{venueName}}. Revisaremos disponibilidad y te contactaremos muy pronto. Seguimiento: {{actionUrl}}',
    },
    {
      serviceId: serviceBySlug['los-planos-natacion-ninos'],
      trigger: NotificationTrigger.DEMAND_WAITLIST,
      channel: NotificationChannel.WHATSAPP,
      subject: null,
      bodyTemplate:
        'Hola {{applicantFirstName}}, el grupo solicitado para {{serviceName}} ({{venueName}}) está completo actualmente. Hemos registrado tu plaza en lista de espera y te avisaremos en cuanto haya hueco.',
    },
    {
      serviceId: serviceBySlug['los-planos-natacion-ninos'],
      trigger: NotificationTrigger.DEMAND_MISSING_DATA,
      channel: NotificationChannel.EMAIL,
      subject: 'Documentación o datos pendientes — {{serviceName}}',
      bodyTemplate:
        'Hola {{applicantFirstName}}, para continuar con tu inscripción en {{serviceName}} necesitamos completar: {{missingFields}}. Puedes enviarlo desde {{actionUrl}}.',
    },
    {
      serviceId: serviceBySlug['los-planos-poblaciones-especiales'],
      trigger: NotificationTrigger.DEMAND_DOCS_PENDING,
      channel: NotificationChannel.EMAIL,
      subject: 'Autorización médica RGPD pendiente — {{serviceName}}',
      bodyTemplate:
        'Hola {{applicantFirstName}}, tu plaza preliminar para {{serviceName}} ({{venueName}}) está reservada. Falta aportar/firmar: {{missingFields}} en {{actionUrl}}.',
    },
    {
      serviceId: serviceBySlug['oposiciones-pruebas-fisicas'],
      trigger: NotificationTrigger.DEMAND_CONFIRMED,
      channel: NotificationChannel.WHATSAPP,
      subject: null,
      bodyTemplate:
        '¡Hola {{applicantFirstName}}! Tu plaza en {{serviceName}} ({{venueName}}) está CONFIRMADA. Consulta horarios y recomendaciones en {{actionUrl}}.',
    },
    {
      serviceId: serviceBySlug['entrenar-t-grupales'],
      trigger: NotificationTrigger.ACTIVITY_PRE_INFO,
      channel: NotificationChannel.EMAIL,
      subject: 'Información previa al inicio — {{serviceName}}',
      bodyTemplate:
        'Hola {{applicantFirstName}}, te recordamos recomendaciones previas para tu sesión de {{serviceName}} en {{venueName}}: trae calzado limpio, agua y llega 10 minutos antes.',
    },
    {
      serviceId: serviceBySlug['eventos-institucionales'],
      trigger: NotificationTrigger.ACTIVITY_POST_INFO,
      channel: NotificationChannel.EMAIL,
      subject: 'Cierre y valoración del servicio — {{serviceName}}',
      bodyTemplate:
        'Hola {{applicantFirstName}}, gracias por confiar en ENTRENAR-T para {{serviceName}} ({{venueName}}). Quedamos a vuestra disposición para futuras ediciones y valoración: {{actionUrl}}.',
    },
    {
      serviceId: serviceBySlug['entrenar-t-grupales'],
      trigger: NotificationTrigger.WAITLIST_PROMOTED,
      channel: NotificationChannel.EMAIL,
      subject: '¡Plaza confirmada desde lista de espera! — {{serviceName}}',
      bodyTemplate:
        'Hola {{applicantFirstName}}, se ha liberado una plaza en {{serviceName}} ({{venueName}}) y tu reserva ha pasado automáticamente a CONFIRMADA. Consulta detalles en {{actionUrl}}.',
    },
    {
      serviceId: serviceBySlug['entrenar-t-grupales'],
      trigger: NotificationTrigger.WAITLIST_PROMOTED,
      channel: NotificationChannel.WHATSAPP,
      subject: null,
      bodyTemplate:
        '¡Buenas noticias {{applicantFirstName}}! Se ha liberado un hueco en {{serviceName}} ({{venueName}}) y tu reserva en lista de espera ha sido CONFIRMADA automáticamente.',
    },
  ];

  for (const tpl of notificationTemplatesData) {
    if (!tpl.serviceId) continue;
    await prisma.serviceNotificationTemplate.upsert({
      where: {
        serviceId_trigger_channel: {
          serviceId: tpl.serviceId,
          trigger: tpl.trigger,
          channel: tpl.channel,
        },
      },
      update: {
        subject: tpl.subject,
        bodyTemplate: tpl.bodyTemplate,
        isActive: true,
      },
      create: {
        serviceId: tpl.serviceId,
        trigger: tpl.trigger,
        channel: tpl.channel,
        subject: tpl.subject,
        bodyTemplate: tpl.bodyTemplate,
      },
    });
  }

  // 9. Perfiles CRM de ejemplo (Tutor + Menor vinculado, Necesidades Especiales RGPD Art. 9, Entidad CIF)
  const demoClientJavier = await prisma.clientProfile.findUnique({
    where: { qrAccessToken: 'QR-ENTRENART-DEMO-CLIENTE-001' },
  });

  if (demoClientJavier && planByCode['PLAN_ET_MENSUAL']) {
    await prisma.clientMembership.upsert({
      where: { id: '00000000-0000-4000-a000-000000000101' },
      update: {
        clientId: demoClientJavier.id,
        planId: planByCode['PLAN_ET_MENSUAL'],
        venueId: venueByCode['ENTRENAR_T'],
        status: MembershipStatus.ACTIVA,
        startDate: new Date('2026-01-01'),
        endDate: new Date('2026-12-31'),
        autoRenew: true,
        deletedAt: null,
      },
      create: {
        id: '00000000-0000-4000-a000-000000000101',
        clientId: demoClientJavier.id,
        planId: planByCode['PLAN_ET_MENSUAL'],
        venueId: venueByCode['ENTRENAR_T'],
        status: MembershipStatus.ACTIVA,
        startDate: new Date('2026-01-01'),
        endDate: new Date('2026-12-31'),
        autoRenew: true,
      },
    });
  }

  const guardianProfile = await prisma.clientProfile.upsert({
    where: { qrAccessToken: 'QR-ENTRENART-TUTOR-001' },
    update: {
      clientType: ClientType.INDIVIDUAL,
      firstName: 'María',
      lastName: 'Sánchez López',
      dniNie: '18765432B',
      email: 'maria.sanchez@ejemplo.es',
      phone: '+34 611 222 333',
      address: 'Av. Aragón 28, 3ºB',
      city: 'Teruel',
      postalCode: '44002',
      iban: 'ES9121000418450200051332',
      sepaMandateRef: 'SEPA-ENT-2026-0002',
      sepaMandateSignedAt: new Date('2026-01-10T10:00:00Z'),
      isActive: true,
      deletedAt: null,
    },
    create: {
      clientType: ClientType.INDIVIDUAL,
      firstName: 'María',
      lastName: 'Sánchez López',
      dniNie: '18765432B',
      email: 'maria.sanchez@ejemplo.es',
      phone: '+34 611 222 333',
      address: 'Av. Aragón 28, 3ºB',
      city: 'Teruel',
      postalCode: '44002',
      qrAccessToken: 'QR-ENTRENART-TUTOR-001',
      iban: 'ES9121000418450200051332',
      sepaMandateRef: 'SEPA-ENT-2026-0002',
      sepaMandateSignedAt: new Date('2026-01-10T10:00:00Z'),
    },
  });

  const minorProfile = await prisma.clientProfile.upsert({
    where: { qrAccessToken: 'QR-ENTRENART-MENOR-001' },
    update: {
      clientType: ClientType.MINOR,
      firstName: 'Leo',
      lastName: 'García Sánchez',
      birthDate: new Date('2018-05-14'),
      guardianId: guardianProfile.id,
      guardianRelationship: 'Madre / Tutora Legal',
      emergencyContactName: 'María Sánchez López',
      emergencyContactPhone: '+34 611 222 333',
      city: 'Teruel',
      notes: 'Grupo natación iniciación tarde.',
      isActive: true,
      deletedAt: null,
    },
    create: {
      clientType: ClientType.MINOR,
      firstName: 'Leo',
      lastName: 'García Sánchez',
      birthDate: new Date('2018-05-14'),
      guardianId: guardianProfile.id,
      guardianRelationship: 'Madre / Tutora Legal',
      emergencyContactName: 'María Sánchez López',
      emergencyContactPhone: '+34 611 222 333',
      city: 'Teruel',
      qrAccessToken: 'QR-ENTRENART-MENOR-001',
      notes: 'Grupo natación iniciación tarde.',
    },
  });

  if (planByCode['CURSO_LP_NINOS_TRIM']) {
    await prisma.clientMembership.upsert({
      where: { id: '00000000-0000-4000-a000-000000000102' },
      update: {
        clientId: minorProfile.id,
        planId: planByCode['CURSO_LP_NINOS_TRIM'],
        venueId: venueByCode['PISCINA_LOS_PLANOS'],
        status: MembershipStatus.ACTIVA,
        startDate: new Date('2026-01-10'),
        endDate: new Date('2026-04-10'),
        deletedAt: null,
      },
      create: {
        id: '00000000-0000-4000-a000-000000000102',
        clientId: minorProfile.id,
        planId: planByCode['CURSO_LP_NINOS_TRIM'],
        venueId: venueByCode['PISCINA_LOS_PLANOS'],
        status: MembershipStatus.ACTIVA,
        startDate: new Date('2026-01-10'),
        endDate: new Date('2026-04-10'),
      },
    });
  }

  const specialNeedsProfile = await prisma.clientProfile.upsert({
    where: { qrAccessToken: 'QR-ENTRENART-ESPECIAL-001' },
    update: {
      clientType: ClientType.SPECIAL_NEEDS,
      firstName: 'Lucía',
      lastName: 'Pérez Torres',
      dniNie: '18555444C',
      birthDate: new Date('1994-11-03'),
      email: 'lucia.perez@ejemplo.es',
      phone: '+34 622 333 444',
      city: 'Teruel',
      medicalInfoProtected: 'RGPD Art. 9: Movilidad reducida leve en miembro inferior derecho; recomendada entrada asistida con grúa/escalera y temperatura de vaso templada.',
      medicalConsentSignedAt: new Date('2026-01-12T09:30:00Z'),
      emergencyContactName: 'Pedro Pérez (Padre)',
      emergencyContactPhone: '+34 622 333 445',
      isActive: true,
      deletedAt: null,
    },
    create: {
      clientType: ClientType.SPECIAL_NEEDS,
      firstName: 'Lucía',
      lastName: 'Pérez Torres',
      dniNie: '18555444C',
      birthDate: new Date('1994-11-03'),
      email: 'lucia.perez@ejemplo.es',
      phone: '+34 622 333 444',
      city: 'Teruel',
      qrAccessToken: 'QR-ENTRENART-ESPECIAL-001',
      medicalInfoProtected: 'RGPD Art. 9: Movilidad reducida leve en miembro inferior derecho; recomendada entrada asistida con grúa/escalera y temperatura de vaso templada.',
      medicalConsentSignedAt: new Date('2026-01-12T09:30:00Z'),
      emergencyContactName: 'Pedro Pérez (Padre)',
      emergencyContactPhone: '+34 622 333 445',
    },
  });

  const institutionProfile = await prisma.clientProfile.upsert({
    where: { qrAccessToken: 'QR-ENTRENART-ENTIDAD-001' },
    update: {
      clientType: ClientType.INSTITUTION,
      firstName: 'CEIP Ensanche',
      lastName: 'Teruel',
      email: 'direccion.ensanche@educa.aragon.es',
      phone: '+34 978 601 200',
      address: 'C/ Joaquín Arnau 12',
      city: 'Teruel',
      postalCode: '44001',
      institutionName: 'Colegio Público Ensanche Teruel',
      institutionCif: 'Q4468001B',
      contactPersonName: 'Ana Belén Martín (Jefa de Estudios)',
      isActive: true,
      deletedAt: null,
    },
    create: {
      clientType: ClientType.INSTITUTION,
      firstName: 'CEIP Ensanche',
      lastName: 'Teruel',
      email: 'direccion.ensanche@educa.aragon.es',
      phone: '+34 978 601 200',
      address: 'C/ Joaquín Arnau 12',
      city: 'Teruel',
      postalCode: '44001',
      qrAccessToken: 'QR-ENTRENART-ENTIDAD-001',
      institutionName: 'Colegio Público Ensanche Teruel',
      institutionCif: 'Q4468001B',
      contactPersonName: 'Ana Belén Martín (Jefa de Estudios)',
    },
  });

  // 10. 3 Demandas de ejemplo en estados distintos con su historial
  const demandsData = [
    {
      id: '00000000-0000-4000-b000-000000000201',
      venueId: venueByCode['LUGAR_VARIABLE'],
      serviceId: serviceBySlug['oposiciones-pruebas-fisicas'],
      status: DemandStatus.CONSULTA,
      applicantFirstName: 'Marcos',
      applicantLastName: 'Beltrán Gil',
      applicantEmail: 'marcos.beltran@ejemplo.es',
      applicantPhone: '+34 633 111 222',
      applicantDni: '18444555D',
      isMinor: false,
      hasMedicalNotes: false,
      answersJson: {
        targetExam: 'Policía Nacional',
        examDateEstimate: 'Noviembre 2026',
        weeklyAvailability: 4,
        previousInjuries: 'Ninguna lesión actual.',
      },
      internalNotes: 'Pendiente llamada inicial para valorar marcas actuales de 1000m y circuito.',
      history: [
        {
          id: '00000000-0000-4000-c000-000000000301',
          fromStatus: null,
          toStatus: DemandStatus.CONSULTA,
          notes: 'Solicitud recibida desde formulario público web.',
        },
      ],
    },
    {
      id: '00000000-0000-4000-b000-000000000202',
      venueId: venueByCode['PISCINA_LOS_PLANOS'],
      serviceId: serviceBySlug['los-planos-natacion-ninos'],
      status: DemandStatus.LISTA_ESPERA,
      applicantFirstName: 'Sofía',
      applicantLastName: 'Herrero Díaz',
      applicantEmail: 'padres.herrero@ejemplo.es',
      applicantPhone: '+34 644 222 333',
      isMinor: true,
      guardianName: 'David Herrero',
      guardianDni: '18333222E',
      guardianPhone: '+34 644 222 333',
      guardianEmail: 'padres.herrero@ejemplo.es',
      hasMedicalNotes: false,
      answersJson: {
        childBirthDate: '2019-03-20',
        swimmingLevel: 'Iniciación (sin flotabilidad)',
        preferredSchedule: 'Martes y Jueves 17:15',
        guardianConsent: true,
      },
      internalNotes: 'Grupo Martes/Jueves 17:15 completo (10/10). Posición #1 en lista de espera.',
      history: [
        {
          id: '00000000-0000-4000-c000-000000000302',
          fromStatus: null,
          toStatus: DemandStatus.CONSULTA,
          notes: 'Inscripción web recibida.',
        },
        {
          id: '00000000-0000-4000-c000-000000000303',
          fromStatus: DemandStatus.CONSULTA,
          toStatus: DemandStatus.LISTA_ESPERA,
          notes: 'Pasado a lista de espera por aforo completo en franja solicitada.',
        },
      ],
    },
    {
      id: '00000000-0000-4000-b000-000000000203',
      venueId: venueByCode['PISCINA_LOS_PLANOS'],
      serviceId: serviceBySlug['los-planos-poblaciones-especiales'],
      status: DemandStatus.PENDIENTE_DOCUMENTACION_PAGO,
      applicantFirstName: 'Mateo',
      applicantLastName: 'Ibáñez Cruz',
      applicantEmail: 'familia.ibanez@ejemplo.es',
      applicantPhone: '+34 655 333 444',
      isMinor: false,
      hasMedicalNotes: true,
      answersJson: {
        supportNeeds: 'Adaptación gradual y ejercicios de equilibrio en vaso poco profundo.',
        medicalConditions: 'TEA grado 1 — requiere rutina visual previa y monitor de referencia.',
        requiresOneToOneSupport: 'Sí',
        rgpdMedicalConsent: true,
      },
      internalNotes: 'Falta adjuntar informe médico/recomendación y firmar autorización RGPD Art. 9.',
      history: [
        {
          id: '00000000-0000-4000-c000-000000000304',
          fromStatus: null,
          toStatus: DemandStatus.CONSULTA,
          notes: 'Solicitud recibida con datos protegidos RGPD.',
        },
        {
          id: '00000000-0000-4000-c000-000000000305',
          fromStatus: DemandStatus.CONSULTA,
          toStatus: DemandStatus.PENDIENTE_DOCUMENTACION_PAGO,
          notes: 'Valoración técnica aprobada; pendiente firma RGPD y justificante de pago.',
        },
      ],
    },
  ];

  for (const d of demandsData) {
    if (!d.venueId || !d.serviceId) continue;
    await prisma.demandSubmission.upsert({
      where: { id: d.id },
      update: {
        venueId: d.venueId,
        serviceId: d.serviceId,
        status: d.status,
        applicantFirstName: d.applicantFirstName,
        applicantLastName: d.applicantLastName,
        applicantEmail: d.applicantEmail,
        applicantPhone: d.applicantPhone,
        applicantDni: d.applicantDni ?? null,
        isMinor: d.isMinor,
        guardianName: d.guardianName ?? null,
        guardianDni: d.guardianDni ?? null,
        guardianPhone: d.guardianPhone ?? null,
        guardianEmail: d.guardianEmail ?? null,
        hasMedicalNotes: d.hasMedicalNotes,
        answersJson: d.answersJson,
        internalNotes: d.internalNotes,
        assignedToUserId: userByEmail['recepcion@entrenar-t.es'],
        deletedAt: null,
      },
      create: {
        id: d.id,
        venueId: d.venueId,
        serviceId: d.serviceId,
        status: d.status,
        applicantFirstName: d.applicantFirstName,
        applicantLastName: d.applicantLastName,
        applicantEmail: d.applicantEmail,
        applicantPhone: d.applicantPhone,
        applicantDni: d.applicantDni ?? null,
        isMinor: d.isMinor,
        guardianName: d.guardianName ?? null,
        guardianDni: d.guardianDni ?? null,
        guardianPhone: d.guardianPhone ?? null,
        guardianEmail: d.guardianEmail ?? null,
        hasMedicalNotes: d.hasMedicalNotes,
        answersJson: d.answersJson,
        internalNotes: d.internalNotes,
        assignedToUserId: userByEmail['recepcion@entrenar-t.es'],
      },
    });

    for (const h of d.history) {
      await prisma.demandStatusHistory.upsert({
        where: { id: h.id },
        update: {
          demandId: d.id,
          fromStatus: h.fromStatus,
          toStatus: h.toStatus,
          changedByUserId: userByEmail['recepcion@entrenar-t.es'],
          notes: h.notes,
        },
        create: {
          id: h.id,
          demandId: d.id,
          fromStatus: h.fromStatus,
          toStatus: h.toStatus,
          changedByUserId: userByEmail['recepcion@entrenar-t.es'],
          notes: h.notes,
        },
      });
    }
  }

  // 11. Grupos Recurrentes (6 grupos repartidos por las 5 sedes, ISO 1=Lunes..7=Domingo)
  const activityGroupsData = [
    {
      code: 'GRP_ET_GRUPAL_MAÑANA',
      venueId: venueByCode['ENTRENAR_T']!,
      serviceId: serviceBySlug['entrenar-t-grupales']!,
      instructorId: employeeMonitor2.id,
      name: 'Fuerza y Funcional Mañana (L-X)',
      level: 'Multinivel',
      maxCapacity: 12,
      dayOfWeek: 1,
      startTime: '09:30',
      endTime: '10:30',
      validFrom: new Date('2026-01-01'),
      validUntil: new Date('2026-12-31'),
    },
    {
      code: 'GRP_LV_OPOSICIONES_TARDE',
      venueId: venueByCode['LUGAR_VARIABLE']!,
      serviceId: serviceBySlug['oposiciones-pruebas-fisicas']!,
      instructorId: employeeMonitor2.id,
      name: 'Oposiciones CNP / Bomberos Pista',
      level: 'Avanzado',
      maxCapacity: 15,
      dayOfWeek: 2,
      startTime: '18:30',
      endTime: '19:45',
      validFrom: new Date('2026-01-01'),
      validUntil: new Date('2026-12-31'),
    },
    {
      code: 'GRP_LP_NATACION_NINOS_1',
      venueId: venueByCode['PISCINA_LOS_PLANOS']!,
      serviceId: serviceBySlug['los-planos-natacion-ninos']!,
      instructorId: employeeMonitor1.id,
      name: 'Natación Niños Iniciación (Vaso 1)',
      level: 'Iniciación',
      maxCapacity: 10,
      dayOfWeek: 3,
      startTime: '17:15',
      endTime: '18:00',
      validFrom: new Date('2026-01-01'),
      validUntil: new Date('2026-06-30'),
    },
    {
      code: 'GRP_LP_POB_ESPECIALES',
      venueId: venueByCode['PISCINA_LOS_PLANOS']!,
      serviceId: serviceBySlug['los-planos-poblaciones-especiales']!,
      instructorId: employeeMonitor1.id,
      name: 'Estimulación Acuática Adaptada',
      level: 'Adaptado',
      maxCapacity: 4,
      dayOfWeek: 4,
      startTime: '11:00',
      endTime: '11:45',
      validFrom: new Date('2026-01-01'),
      validUntil: new Date('2026-12-31'),
    },
    {
      code: 'GRP_SJ_PILATES_TARDE',
      venueId: venueByCode['SAN_JULIAN']!,
      serviceId: serviceBySlug['san-julian-pilates']!,
      instructorId: employeeMonitor1.id,
      name: 'Pilates Suelo San Julián',
      level: 'General',
      maxCapacity: 16,
      dayOfWeek: 5,
      startTime: '19:00',
      endTime: '19:55',
      validFrom: new Date('2026-01-01'),
      validUntil: new Date('2026-12-31'),
    },
    {
      code: 'GRP_OC_EVENTOS_ESCOLARES',
      venueId: venueByCode['OCASIONALES']!,
      serviceId: serviceBySlug['eventos-institucionales']!,
      instructorId: employeeMonitor2.id,
      name: 'Jornadas Deportivas Escolares',
      level: 'Institucional',
      maxCapacity: 40,
      dayOfWeek: 6,
      startTime: '10:00',
      endTime: '13:00',
      validFrom: new Date('2026-01-01'),
      validUntil: new Date('2026-12-31'),
    },
  ];

  const groupByCode: Record<string, string> = {};
  for (const grp of activityGroupsData) {
    const savedGroup = await prisma.activityGroup.upsert({
      where: { code: grp.code },
      update: {
        venueId: grp.venueId,
        serviceId: grp.serviceId,
        instructorId: grp.instructorId,
        name: grp.name,
        level: grp.level,
        maxCapacity: grp.maxCapacity,
        dayOfWeek: grp.dayOfWeek,
        startTime: grp.startTime,
        endTime: grp.endTime,
        validFrom: grp.validFrom,
        validUntil: grp.validUntil,
        isActive: true,
        deletedAt: null,
      },
      create: grp,
    });
    groupByCode[grp.code] = savedGroup.id;
  }

  // 12. Sesiones de la semana actual (12 sesiones, incluyendo varias para HOY)
  const now = new Date();
  const makeDayTime = (dayOffset: number, hour: number, minute: number, durationMinutes: number) => {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset, hour, minute, 0, 0);
    const end = new Date(start.getTime() + durationMinutes * 60_000);
    return { start, end };
  };

  const sessionsData = [
    {
      id: '00000000-0000-4000-d000-000000000401',
      venueId: venueByCode['ENTRENAR_T']!,
      serviceId: serviceBySlug['entrenar-t-grupales']!,
      groupId: groupByCode['GRP_ET_GRUPAL_MAÑANA'] ?? null,
      instructorId: employeeMonitor2.id,
      title: 'Entrenamiento Funcional (Aforo Completo + Espera)',
      ...makeDayTime(0, 9, 30, 60),
      capacity: 2,
      notes: 'Sesión demo con lista de espera activa para pruebas de promoción automática.',
    },
    {
      id: '00000000-0000-4000-d000-000000000402',
      venueId: venueByCode['PISCINA_LOS_PLANOS']!,
      serviceId: serviceBySlug['los-planos-natacion-ninos']!,
      groupId: groupByCode['GRP_LP_NATACION_NINOS_1'] ?? null,
      instructorId: employeeMonitor1.id,
      title: 'Natación Niños — Grupo Iniciación (Hoy)',
      ...makeDayTime(0, 17, 15, 45),
      capacity: 10,
      notes: 'Uso de tabla y churros en calle 2 y 3.',
    },
    {
      id: '00000000-0000-4000-d000-000000000403',
      venueId: venueByCode['LUGAR_VARIABLE']!,
      serviceId: serviceBySlug['oposiciones-pruebas-fisicas']!,
      groupId: groupByCode['GRP_LV_OPOSICIONES_TARDE'] ?? null,
      instructorId: employeeMonitor2.id,
      title: 'Oposiciones — Series 1000m y Circuito Agilidad (Hoy)',
      ...makeDayTime(0, 18, 30, 75),
      capacity: 15,
      notes: 'Pistas de Atletismo Navarro Bau.',
    },
    {
      id: '00000000-0000-4000-d000-000000000404',
      venueId: venueByCode['SAN_JULIAN']!,
      serviceId: serviceBySlug['san-julian-pilates']!,
      groupId: groupByCode['GRP_SJ_PILATES_TARDE'] ?? null,
      instructorId: employeeMonitor1.id,
      title: 'Pilates Suelo — Tarde (Hoy)',
      ...makeDayTime(0, 19, 30, 55),
      capacity: 16,
      notes: 'Sala polivalente planta baja.',
    },
    {
      id: '00000000-0000-4000-d000-000000000405',
      venueId: venueByCode['PISCINA_LOS_PLANOS']!,
      serviceId: serviceBySlug['los-planos-poblaciones-especiales']!,
      groupId: groupByCode['GRP_LP_POB_ESPECIALES'] ?? null,
      instructorId: employeeMonitor1.id,
      title: 'Estimulación Acuática Especial (Ayer)',
      ...makeDayTime(-1, 11, 0, 45),
      capacity: 4,
      notes: 'Vaso de enseñanza a 30°C.',
    },
    {
      id: '00000000-0000-4000-d000-000000000406',
      venueId: venueByCode['ENTRENAR_T']!,
      serviceId: serviceBySlug['entrenar-t-individuales']!,
      groupId: null,
      instructorId: employeeMonitor2.id,
      title: 'Entrenamiento Personal Readaptación (Ayer)',
      ...makeDayTime(-1, 16, 0, 60),
      capacity: 2,
      notes: 'Evaluación funcional de rodilla.',
    },
    {
      id: '00000000-0000-4000-d000-000000000407',
      venueId: venueByCode['PISCINA_LOS_PLANOS']!,
      serviceId: serviceBySlug['los-planos-natacion-bebes']!,
      groupId: null,
      instructorId: employeeMonitor1.id,
      title: 'Matronatación Bebés 18-36m (Mañana)',
      ...makeDayTime(1, 10, 30, 30),
      capacity: 8,
      notes: 'Acompañamiento obligatorio de adulto en el agua.',
    },
    {
      id: '00000000-0000-4000-d000-000000000408',
      venueId: venueByCode['SAN_JULIAN']!,
      serviceId: serviceBySlug['san-julian-gimnasia-mantenimiento']!,
      groupId: null,
      instructorId: employeeMonitor1.id,
      title: 'Gimnasia de Mantenimiento Activo (Mañana)',
      ...makeDayTime(1, 11, 30, 55),
      capacity: 20,
      notes: 'Trabajo de movilidad y bandas elásticas.',
    },
    {
      id: '00000000-0000-4000-d000-000000000409',
      venueId: venueByCode['PISCINA_LOS_PLANOS']!,
      serviceId: serviceBySlug['los-planos-natacion-adultos']!,
      groupId: null,
      instructorId: employeeMonitor1.id,
      title: 'Natación Adultos Perfeccionamiento (+2 días)',
      ...makeDayTime(2, 20, 0, 45),
      capacity: 12,
      notes: 'Técnica de virajes y respiración bilateral.',
    },
    {
      id: '00000000-0000-4000-d000-000000000410',
      venueId: venueByCode['ENTRENAR_T']!,
      serviceId: serviceBySlug['entrenar-t-grupales']!,
      groupId: groupByCode['GRP_ET_GRUPAL_MAÑANA'] ?? null,
      instructorId: employeeMonitor2.id,
      title: 'Fuerza Metabólica en Circuito (+2 días)',
      ...makeDayTime(2, 18, 0, 60),
      capacity: 12,
      notes: 'Traer toalla y agua.',
    },
    {
      id: '00000000-0000-4000-d000-000000000411',
      venueId: venueByCode['PISCINA_LOS_PLANOS']!,
      serviceId: serviceBySlug['los-planos-natacion-particulares']!,
      groupId: null,
      instructorId: employeeMonitor1.id,
      title: 'Clase Particular Técnica Crol (+3 días)',
      ...makeDayTime(3, 12, 30, 45),
      capacity: 1,
      notes: 'Sesión individualizada.',
    },
    {
      id: '00000000-0000-4000-d000-000000000412',
      venueId: venueByCode['OCASIONALES']!,
      serviceId: serviceBySlug['eventos-institucionales']!,
      groupId: groupByCode['GRP_OC_EVENTOS_ESCOLARES'] ?? null,
      instructorId: employeeMonitor2.id,
      title: 'Jornada Multideporte CEIP Ensanche (+4 días)',
      ...makeDayTime(4, 10, 0, 180),
      capacity: 40,
      notes: 'Desplazamiento al patio del centro escolar.',
    },
  ];

  for (const s of sessionsData) {
    await prisma.classSession.upsert({
      where: { id: s.id },
      update: {
        venueId: s.venueId,
        serviceId: s.serviceId,
        groupId: s.groupId,
        instructorId: s.instructorId,
        title: s.title,
        startsAt: s.start,
        endsAt: s.end,
        capacity: s.capacity,
        notes: s.notes,
        isCancelled: false,
        deletedAt: null,
      },
      create: {
        id: s.id,
        venueId: s.venueId,
        serviceId: s.serviceId,
        groupId: s.groupId,
        instructorId: s.instructorId,
        title: s.title,
        startsAt: s.start,
        endsAt: s.end,
        capacity: s.capacity,
        notes: s.notes,
      },
    });
  }

  // 13. Reservas de ejemplo (sesión llena con LISTA_ESPERA + asistencia/notas)
  const bookingsData = [
    // Sesión 401 (aforo=2): Javier & María RESERVADA, Lucía en LISTA_ESPERA (#1)
    ...(demoClientJavier
      ? [
          {
            sessionId: '00000000-0000-4000-d000-000000000401',
            clientId: demoClientJavier.id,
            membershipId: '00000000-0000-4000-a000-000000000101',
            status: BookingStatus.RESERVADA,
            waitlistPosition: null,
            checkedInAt: null,
            progressNote: 'Aumenta carga en sentadilla goblet a 20kg.',
            incidentNote: null,
          },
        ]
      : []),
    {
      sessionId: '00000000-0000-4000-d000-000000000401',
      clientId: guardianProfile.id,
      membershipId: null,
      status: BookingStatus.RESERVADA,
      waitlistPosition: null,
      checkedInAt: null,
      progressNote: null,
      incidentNote: null,
    },
    {
      sessionId: '00000000-0000-4000-d000-000000000401',
      clientId: specialNeedsProfile.id,
      membershipId: null,
      status: BookingStatus.LISTA_ESPERA,
      waitlistPosition: 1,
      checkedInAt: null,
      progressNote: null,
      incidentNote: null,
    },
    // Sesión 402 (Natación Niños hoy): Leo RESERVADA
    {
      sessionId: '00000000-0000-4000-d000-000000000402',
      clientId: minorProfile.id,
      membershipId: '00000000-0000-4000-a000-000000000102',
      status: BookingStatus.RESERVADA,
      waitlistPosition: null,
      checkedInAt: null,
      progressNote: 'Buen control de burbujas y flotación dorsal.',
      incidentNote: null,
    },
    // Sesión 405 (Ayer Estimulación Especial): Lucía ASISTIDA con progressNote e incidentNote
    {
      sessionId: '00000000-0000-4000-d000-000000000405',
      clientId: specialNeedsProfile.id,
      membershipId: null,
      status: BookingStatus.ASISTIDA,
      waitlistPosition: null,
      checkedInAt: makeDayTime(-1, 10, 55, 45).start,
      progressNote: 'Completa 4 largos asistidos de movilidad articular sin fatiga.',
      incidentNote: 'Leve molestia en tobillo derecho al salir de la escalera; aplicado hielo preventivo 10 min.',
    },
    // Sesión 403 (Oposiciones hoy): Javier RESERVADA
    ...(demoClientJavier
      ? [
          {
            sessionId: '00000000-0000-4000-d000-000000000403',
            clientId: demoClientJavier.id,
            membershipId: null,
            status: BookingStatus.RESERVADA,
            waitlistPosition: null,
            checkedInAt: null,
            progressNote: null,
            incidentNote: null,
          },
        ]
      : []),
  ];

  for (const b of bookingsData) {
    await prisma.booking.upsert({
      where: {
        sessionId_clientId: {
          sessionId: b.sessionId,
          clientId: b.clientId,
        },
      },
      update: {
        membershipId: b.membershipId,
        status: b.status,
        waitlistPosition: b.waitlistPosition,
        checkedInAt: b.checkedInAt,
        progressNote: b.progressNote,
        incidentNote: b.incidentNote,
        cancelledAt: null,
      },
      create: {
        sessionId: b.sessionId,
        clientId: b.clientId,
        membershipId: b.membershipId,
        status: b.status,
        waitlistPosition: b.waitlistPosition,
        checkedInAt: b.checkedInAt,
        progressNote: b.progressNote,
        incidentNote: b.incidentNote,
      },
    });
  }

  // 14. RRHH, Fichaje Inmutable ITSS, Rectificaciones, Variaciones, Permisos, Documentos y Alertas (Fase 4)
  const computeSeedTimeHash = (payload: {
    employeeId: string;
    workDate: string;
    serverTimestamp: string;
    entryType: TimeEntryType;
    method: TimeEntryMethod;
    prevEntryHash: string | null;
  }) =>
    createHash('sha256')
      .update(
        [
          payload.employeeId,
          payload.workDate,
          payload.serverTimestamp,
          payload.entryType,
          payload.method,
          payload.prevEntryHash ?? 'GENESIS',
        ].join('|'),
      )
      .digest('hex');

  const toDateOnly = (d: Date) => new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const toIsoDate = (d: Date) => toDateOnly(d).toISOString().slice(0, 10);

  // Últimos 3 días laborables + hoy
  const recentWorkDays: Date[] = [];
  for (let offset = -5; offset <= 0; offset++) {
    const candidate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    const dow = candidate.getDay();
    if (dow !== 0 && dow !== 6) {
      recentWorkDays.push(candidate);
    }
  }
  const last4WorkDays = recentWorkDays.slice(-4);

  const seedChainForEmployee = async (
    employeeId: string,
    venueId: string,
    idPrefix: string,
    includeTodayClockOut: boolean,
  ) => {
    let prevHash: string | null = null;
    let firstEntryId: string | null = null;
    let entrySeq = 1;

    for (let i = 0; i < last4WorkDays.length; i++) {
      const day = last4WorkDays[i]!;
      const isToday = i === last4WorkDays.length - 1;
      const workDate = toDateOnly(day);
      const workDateIso = toIsoDate(day);

      const slots: Array<{ hour: number; min: number; type: TimeEntryType; method: TimeEntryMethod; notes: string }> = [
        { hour: 9, min: 0, type: TimeEntryType.CLOCK_IN, method: TimeEntryMethod.WEB_PORTAL, notes: 'Entrada jornada' },
        { hour: 13, min: 30, type: TimeEntryType.PAUSE_START, method: TimeEntryMethod.WEB_PORTAL, notes: 'Pausa comida / descanso' },
        { hour: 14, min: 15, type: TimeEntryType.PAUSE_END, method: TimeEntryMethod.WEB_PORTAL, notes: 'Reanudación tarde' },
      ];
      if (!isToday || includeTodayClockOut) {
        slots.push({ hour: 17, min: 30, type: TimeEntryType.CLOCK_OUT, method: TimeEntryMethod.WEB_PORTAL, notes: 'Salida jornada' });
      }

      for (const slot of slots) {
        const ts = new Date(day.getFullYear(), day.getMonth(), day.getDate(), slot.hour, slot.min, 0, 0);
        const hash = computeSeedTimeHash({
          employeeId,
          workDate: workDateIso,
          serverTimestamp: ts.toISOString(),
          entryType: slot.type,
          method: slot.method,
          prevEntryHash: prevHash,
        });
        const entryId = `00000000-0000-4000-e${idPrefix}-000000000${String(entrySeq).padStart(3, '0')}`;
        if (!firstEntryId) firstEntryId = entryId;

        await prisma.timeEntry.upsert({
          where: { id: entryId },
          update: {},
          create: {
            id: entryId,
            employeeId,
            venueId,
            serverTimestamp: ts,
            workDate,
            entryType: slot.type,
            method: slot.method,
            ipAddress: '127.0.0.1',
            userAgent: 'ENTRENAR-T Seed/1.0',
            notes: slot.notes,
            integrityHash: hash,
            prevEntryHash: prevHash,
          },
        });

        prevHash = hash;
        entrySeq++;
      }
    }

    return firstEntryId;
  };

  const emp1FirstEntryId = await seedChainForEmployee(
    employeeMonitor1.id,
    venueByCode['PISCINA_LOS_PLANOS']!,
    '101',
    false,
  );
  await seedChainForEmployee(
    employeeMonitor2.id,
    venueByCode['ENTRENAR_T']!,
    '102',
    true,
  );

  if (emp1FirstEntryId) {
    const rectDate = last4WorkDays[0] ?? now;
    const requestedTs = new Date(rectDate.getFullYear(), rectDate.getMonth(), rectDate.getDate(), 8, 45, 0, 0);
    const rectHash = createHash('sha256')
      .update([emp1FirstEntryId, employeeMonitor1.id, requestedTs.toISOString(), 'CLOCK_IN'].join('|'))
      .digest('hex');

    await prisma.timeEntryRectification.upsert({
      where: { id: '00000000-0000-4000-e200-000000000001' },
      update: {},
      create: {
        id: '00000000-0000-4000-e200-000000000001',
        originalEntryId: emp1FirstEntryId,
        employeeId: employeeMonitor1.id,
        requestedTimestamp: requestedTs,
        requestedEntryType: TimeEntryType.CLOCK_IN,
        reason: 'Acceso previo a vestuario y preparación de material acuático a las 08:45 antes del fichaje web.',
        status: RectificationStatus.PENDING,
        requestedByUserId: userByEmail['monitor@entrenar-t.es']!,
        integrityHash: rectHash,
      },
    });
  }

  // 2 Variaciones contractuales
  const variationsData = [
    {
      id: '00000000-0000-4000-e300-000000000001',
      employeeId: employeeMonitor1.id,
      variationType: 'ALTA_INICIAL',
      effectiveDate: new Date('2024-09-01'),
      previousValueJson: { weeklyHours: 0, contractType: 'NONE' },
      newValueJson: { weeklyHours: 30, contractType: 'INDEFINIDO_TIEMPO_PARCIAL' },
      reason: 'Alta inicial como Monitora Deportiva en Piscina Los Planos.',
    },
    {
      id: '00000000-0000-4000-e300-000000000002',
      employeeId: employeeMonitor1.id,
      variationType: 'AMPLIACION_JORNADA',
      effectiveDate: new Date('2025-09-01'),
      previousValueJson: { weeklyHours: 30, contractType: 'INDEFINIDO_TIEMPO_PARCIAL' },
      newValueJson: { weeklyHours: 38.5, contractType: 'INDEFINIDO_TIEMPO_COMPLETO' },
      reason: 'Ampliación a jornada completa por incremento de grupos infantiles y Pilates San Julián.',
    },
  ];

  for (const v of variationsData) {
    await prisma.employmentVariation.upsert({
      where: { id: v.id },
      update: {
        variationType: v.variationType,
        effectiveDate: v.effectiveDate,
        previousValueJson: v.previousValueJson,
        newValueJson: v.newValueJson,
        reason: v.reason,
        recordedByUserId: userByEmail['direccion@entrenar-t.es']!,
      },
      create: {
        id: v.id,
        employeeId: v.employeeId,
        variationType: v.variationType,
        effectiveDate: v.effectiveDate,
        previousValueJson: v.previousValueJson,
        newValueJson: v.newValueJson,
        reason: v.reason,
        recordedByUserId: userByEmail['direccion@entrenar-t.es']!,
      },
    });
  }

  // 2 Solicitudes de Vacaciones/Permisos con snapshot de validación
  const leavesData = [
    {
      id: '00000000-0000-4000-e400-000000000001',
      employeeId: employeeMonitor1.id,
      type: LeaveType.ASUNTOS_PROPIOS,
      status: LeaveStatus.APPROVED,
      startDate: new Date('2026-03-16'),
      endDate: new Date('2026-03-16'),
      totalDays: 1,
      reason: 'Gestiones administrativas personales.',
      justificationFileUrl: null,
      agreementValidationSnapshot: {
        valid: true,
        maxAllowedDays: 2,
        usedDaysBefore: 0,
        remainingDaysAfter: 1,
        warnings: [],
      },
      reviewedByUserId: userByEmail['direccion@entrenar-t.es']!,
      reviewedAt: new Date('2026-03-02T10:00:00Z'),
      reviewNotes: 'Aprobado conforme al Art. 32 del Convenio Estatal.',
    },
    {
      id: '00000000-0000-4000-e400-000000000002',
      employeeId: employeeMonitor2.id,
      type: LeaveType.VACACIONES,
      status: LeaveStatus.PENDING,
      startDate: new Date('2026-08-03'),
      endDate: new Date('2026-08-07'),
      totalDays: 5,
      reason: 'Vacaciones de verano primer turno.',
      justificationFileUrl: null,
      agreementValidationSnapshot: {
        valid: true,
        maxAllowedDays: 30,
        usedDaysBefore: 0,
        remainingDaysAfter: 25,
        warnings: [],
      },
      reviewedByUserId: null,
      reviewedAt: null,
      reviewNotes: null,
    },
  ];

  for (const lr of leavesData) {
    await prisma.leaveRequest.upsert({
      where: { id: lr.id },
      update: {
        type: lr.type,
        status: lr.status,
        startDate: lr.startDate,
        endDate: lr.endDate,
        totalDays: lr.totalDays,
        reason: lr.reason,
        justificationFileUrl: lr.justificationFileUrl,
        agreementValidationSnapshot: lr.agreementValidationSnapshot,
        reviewedByUserId: lr.reviewedByUserId,
        reviewedAt: lr.reviewedAt,
        reviewNotes: lr.reviewNotes,
      },
      create: lr,
    });
  }

  // 4 Documentos Laborales (contrato firmado, nómina, Delitos Sexuales próximo a caducar, Socorrismo firmado)
  const in20Days = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 20);
  const in10Months = new Date(now.getFullYear(), now.getMonth() + 10, now.getDate());
  const sampleSignature = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

  const hrDocsData = [
    {
      id: '00000000-0000-4000-e500-000000000001',
      employeeId: employeeMonitor1.id,
      title: 'Contrato Indefinido Tiempo Completo (Ampliación 38,5h)',
      category: 'CONTRACT',
      status: DocumentStatus.VERIFICADO,
      fileUrl: '/docs/hr/contrato-emp001.pdf',
      signatureDataUrl: sampleSignature,
      signedAt: new Date('2025-09-01T09:00:00Z'),
      isMandatory: true,
      issuedAt: new Date('2025-09-01'),
      expiresAt: null,
      verifiedByUserId: userByEmail['direccion@entrenar-t.es']!,
      verifiedAt: new Date('2025-09-01T10:00:00Z'),
      notes: 'Contrato firmado digitalmente y archivado.',
    },
    {
      id: '00000000-0000-4000-e500-000000000002',
      employeeId: employeeMonitor1.id,
      title: 'Nómina Mensual — Último Periodo',
      category: 'PAYSLIP',
      status: DocumentStatus.FIRMADO,
      fileUrl: '/docs/hr/nomina-emp001.pdf',
      signatureDataUrl: sampleSignature,
      signedAt: new Date('2026-02-01T12:00:00Z'),
      isMandatory: false,
      issuedAt: new Date('2026-01-31'),
      expiresAt: null,
      verifiedByUserId: null,
      verifiedAt: null,
      notes: 'Recibí firmado por la trabajadora.',
    },
    {
      id: '00000000-0000-4000-e500-000000000003',
      employeeId: employeeMonitor1.id,
      title: 'Certificado Negativo de Delitos de Naturaleza Sexual',
      category: 'SEX_OFFENDER_CERT',
      status: DocumentStatus.VERIFICADO,
      fileUrl: '/docs/hr/cert-delitos-emp001.pdf',
      signatureDataUrl: null,
      signedAt: null,
      isMandatory: true,
      issuedAt: new Date('2025-04-01'),
      expiresAt: toDateOnly(in20Days),
      verifiedByUserId: userByEmail['direccion@entrenar-t.es']!,
      verifiedAt: new Date('2025-04-02T11:00:00Z'),
      notes: 'Obligatorio para actividades con menores (Piscina Los Planos). Próximo a renovación.',
    },
    {
      id: '00000000-0000-4000-e500-000000000004',
      employeeId: employeeMonitor1.id,
      title: 'Titulación Oficial Socorrismo Acuático y DESA',
      category: 'LIFEGUARD_LICENSE',
      status: DocumentStatus.FIRMADO,
      fileUrl: '/docs/hr/socorrismo-emp001.pdf',
      signatureDataUrl: sampleSignature,
      signedAt: new Date('2025-10-10T08:30:00Z'),
      isMandatory: true,
      issuedAt: new Date('2025-10-05'),
      expiresAt: toDateOnly(in10Months),
      verifiedByUserId: userByEmail['direccion@entrenar-t.es']!,
      verifiedAt: new Date('2025-10-10T09:00:00Z'),
      notes: 'Vigente con reciclaje DESA actualizado.',
    },
  ];

  for (const doc of hrDocsData) {
    await prisma.hRDocument.upsert({
      where: { id: doc.id },
      update: {
        title: doc.title,
        category: doc.category,
        status: doc.status,
        fileUrl: doc.fileUrl,
        signatureDataUrl: doc.signatureDataUrl,
        signedAt: doc.signedAt,
        isMandatory: doc.isMandatory,
        issuedAt: doc.issuedAt,
        expiresAt: doc.expiresAt,
        verifiedByUserId: doc.verifiedByUserId,
        verifiedAt: doc.verifiedAt,
        notes: doc.notes,
        deletedAt: null,
      },
      create: doc,
    });
  }

  // 3 Alertas Laborales
  const hrAlertsData = [
    {
      id: '00000000-0000-4000-e600-000000000001',
      employeeId: employeeMonitor1.id,
      type: HRAlertType.SEX_OFFENDER_CERT_EXPIRING,
      severity: HRAlertSeverity.WARNING,
      title: 'Certificado Delitos Sexuales próximo a caducar (EMP-001)',
      description: 'El Certificado de Delitos Sexuales de Sofía Navarro vence en menos de 30 días. Requerido para Natación Niños y Bebés.',
      dueDate: toDateOnly(in20Days),
      isResolved: false,
    },
    {
      id: '00000000-0000-4000-e600-000000000002',
      employeeId: employeeMonitor1.id,
      type: HRAlertType.MISSING_CLOCK_OUT,
      severity: HRAlertSeverity.INFO,
      title: 'Jornada abierta en curso sin salida registrada (EMP-001)',
      description: 'La trabajadora tiene entrada registrada hoy pendiente de cierre de salida al finalizar su turno.',
      dueDate: toDateOnly(now),
      isResolved: false,
    },
    {
      id: '00000000-0000-4000-e600-000000000003',
      employeeId: employeeMonitor2.id,
      type: HRAlertType.MISSING_MANDATORY_DOC,
      severity: HRAlertSeverity.CRITICAL,
      title: 'Falta Certificado de Delitos Sexuales en expediente (EMP-002)',
      description: 'David Torres no tiene cargado el certificado obligatorio en el gestor documental RRHH.',
      dueDate: toDateOnly(in20Days),
      isResolved: false,
    },
  ];

  for (const alert of hrAlertsData) {
    await prisma.hRAlert.upsert({
      where: { id: alert.id },
      update: {
        type: alert.type,
        severity: alert.severity,
        title: alert.title,
        description: alert.description,
        dueDate: alert.dueDate,
        isResolved: alert.isResolved,
      },
      create: alert,
    });
  }

  // 15. Proveedores, Gastos por Sede, Facturación VERI*FACTU y Pagos SEPA (Fase 5)
  const suppliersData = [
    {
      id: '00000000-0000-4000-f100-000000000001',
      name: 'Ayuntamiento de Teruel (Alquiler Calles Piscina Los Planos)',
      nif: 'P4422900A',
      email: 'deportes@teruel.es',
      phone: '+34 978 619 900',
      address: 'Plaza de la Catedral 1, 44001 Teruel',
      iban: 'ES1220853801120300012345',
      defaultCategory: ExpenseCategory.ALQUILER_INSTALACION,
    },
    {
      id: '00000000-0000-4000-f100-000000000002',
      name: 'Iberdrola Energía',
      nif: 'A95758389',
      email: 'empresas@iberdrola.es',
      phone: '+34 900 225 235',
      address: 'Plaza Euskadi 5, 48009 Bilbao',
      iban: 'ES8500491500051234567892',
      defaultCategory: ExpenseCategory.SUMINISTROS,
    },
    {
      id: '00000000-0000-4000-f100-000000000003',
      name: 'Decathlon Pro Material Deportivo',
      nif: 'B79935607',
      email: 'pro.espana@decathlon.com',
      phone: '+34 916 573 800',
      address: 'C/ Salvador de Madariaga s/n, 28702 San Sebastián de los Reyes',
      iban: 'ES4401825322210201556677',
      defaultCategory: ExpenseCategory.MATERIAL_DEPORTIVO,
    },
    {
      id: '00000000-0000-4000-f100-000000000004',
      name: 'Asesoría Fiscal Aragón',
      nif: 'B44198765',
      email: 'fiscal@asesoriaaragon.es',
      phone: '+34 978 604 510',
      address: 'C/ San Juan 8, 44001 Teruel',
      iban: 'ES2130800001122334455667',
      defaultCategory: ExpenseCategory.ASESORIA_LEGAL,
    },
  ];

  const supplierByNif: Record<string, string> = {};
  for (const sup of suppliersData) {
    const savedSupplier = await prisma.supplier.upsert({
      where: { nif: sup.nif },
      update: {
        name: sup.name,
        email: sup.email,
        phone: sup.phone,
        address: sup.address,
        iban: sup.iban,
        defaultCategory: sup.defaultCategory,
        isActive: true,
        deletedAt: null,
      },
      create: sup,
    });
    supplierByNif[sup.nif] = savedSupplier.id;
  }

  // 6 Gastos repartidos por las 5 sedes y varios trimestres de 2026 con IVA e IRPF
  const expensesData = [
    {
      id: '00000000-0000-4000-f200-000000000001',
      venueId: venueByCode['PISCINA_LOS_PLANOS']!,
      serviceId: serviceBySlug['los-planos-natacion-ninos'] ?? null,
      supplierId: supplierByNif['P4422900A']!,
      category: ExpenseCategory.ALQUILER_INSTALACION,
      invoiceReference: 'AYTO-LP-2026-T1',
      description: 'Canon municipal alquiler de calles vaso enseñanza y 25m (T1 2026)',
      expenseDate: new Date('2026-01-15'),
      subtotal: 1200.0,
      taxRate: 21.0,
      taxAmount: 252.0,
      irpfRate: 0.0,
      irpfAmount: 0.0,
      totalAmount: 1452.0,
      isPaid: true,
      paidAt: new Date('2026-01-20T10:00:00Z'),
    },
    {
      id: '00000000-0000-4000-f200-000000000002',
      venueId: venueByCode['ENTRENAR_T']!,
      serviceId: serviceBySlug['entrenar-t-grupales'] ?? null,
      supplierId: supplierByNif['A95758389']!,
      category: ExpenseCategory.SUMINISTROS,
      invoiceReference: 'IBE-2026-0021',
      description: 'Suministro eléctrico y climatización centro ENTRENAR-T (T1 2026)',
      expenseDate: new Date('2026-02-10'),
      subtotal: 340.0,
      taxRate: 21.0,
      taxAmount: 71.4,
      irpfRate: 0.0,
      irpfAmount: 0.0,
      totalAmount: 411.4,
      isPaid: true,
      paidAt: new Date('2026-02-15T10:00:00Z'),
    },
    {
      id: '00000000-0000-4000-f200-000000000003',
      venueId: venueByCode['LUGAR_VARIABLE']!,
      serviceId: serviceBySlug['oposiciones-pruebas-fisicas'] ?? null,
      supplierId: supplierByNif['B79935607']!,
      category: ExpenseCategory.MATERIAL_DEPORTIVO,
      invoiceReference: 'DEC-2026-884',
      description: 'Vallas agilidad, conos cronometraje y balón medicinal oposiciones (T2 2026)',
      expenseDate: new Date('2026-04-08'),
      subtotal: 480.0,
      taxRate: 21.0,
      taxAmount: 100.8,
      irpfRate: 0.0,
      irpfAmount: 0.0,
      totalAmount: 580.8,
      isPaid: true,
      paidAt: new Date('2026-04-12T10:00:00Z'),
    },
    {
      id: '00000000-0000-4000-f200-000000000004',
      venueId: venueByCode['SAN_JULIAN']!,
      serviceId: serviceBySlug['san-julian-pilates'] ?? null,
      supplierId: supplierByNif['B79935607']!,
      category: ExpenseCategory.MATERIAL_DEPORTIVO,
      invoiceReference: 'DEC-2026-991',
      description: 'Colchonetas Pilates alta densidad y bandas elásticas San Julián (T2 2026)',
      expenseDate: new Date('2026-05-14'),
      subtotal: 290.0,
      taxRate: 21.0,
      taxAmount: 60.9,
      irpfRate: 0.0,
      irpfAmount: 0.0,
      totalAmount: 350.9,
      isPaid: true,
      paidAt: new Date('2026-05-18T10:00:00Z'),
    },
    {
      id: '00000000-0000-4000-f200-000000000005',
      venueId: venueByCode['ENTRENAR_T']!,
      serviceId: null,
      supplierId: supplierByNif['B44198765']!,
      category: ExpenseCategory.ASESORIA_LEGAL,
      invoiceReference: 'AFA-2026-045',
      description: 'Asesoría laboral, fiscal y cumplimiento VERI*FACTU / ITSS (T2 2026)',
      expenseDate: new Date('2026-06-25'),
      subtotal: 400.0,
      taxRate: 21.0,
      taxAmount: 84.0,
      irpfRate: 15.0,
      irpfAmount: 60.0,
      totalAmount: 424.0,
      isPaid: true,
      paidAt: new Date('2026-06-30T10:00:00Z'),
    },
    {
      id: '00000000-0000-4000-f200-000000000006',
      venueId: venueByCode['OCASIONALES']!,
      serviceId: serviceBySlug['eventos-institucionales'] ?? null,
      supplierId: supplierByNif['B44198765']!,
      category: ExpenseCategory.SEGUROS,
      invoiceReference: 'SEG-EVT-2026-07',
      description: 'Ampliación póliza RC y accidentes eventos deportivos exteriores (T3 2026)',
      expenseDate: new Date('2026-07-10'),
      subtotal: 220.0,
      taxRate: 0.0,
      taxAmount: 0.0,
      irpfRate: 0.0,
      irpfAmount: 0.0,
      totalAmount: 220.0,
      isPaid: false,
      paidAt: null,
    },
  ];

  for (const exp of expensesData) {
    await prisma.expense.upsert({
      where: { id: exp.id },
      update: {
        venueId: exp.venueId,
        serviceId: exp.serviceId,
        supplierId: exp.supplierId,
        category: exp.category,
        invoiceReference: exp.invoiceReference,
        description: exp.description,
        expenseDate: exp.expenseDate,
        subtotal: exp.subtotal,
        taxRate: exp.taxRate,
        taxAmount: exp.taxAmount,
        irpfRate: exp.irpfRate,
        irpfAmount: exp.irpfAmount,
        totalAmount: exp.totalAmount,
        isPaid: exp.isPaid,
        paidAt: exp.paidAt,
        recordedByUserId: userByEmail['direccion@entrenar-t.es']!,
        deletedAt: null,
      },
      create: {
        ...exp,
        recordedByUserId: userByEmail['direccion@entrenar-t.es']!,
      },
    });
  }

  // 4 Facturas / Presupuestos + Líneas + FiscalEventLog encadenado VERI*FACTU
  const seriesF2026 = await prisma.invoiceSeries.findUniqueOrThrow({ where: { code: 'F2026' } });
  const seriesFS2026 = await prisma.invoiceSeries.findUniqueOrThrow({ where: { code: 'FS2026' } });
  const seriesP2026 = await prisma.invoiceSeries.findUniqueOrThrow({ where: { code: 'P2026' } });

  const issuerName = 'ENTRENAR-T SERVICIOS DEPORTIVOS S.L.';
  const issuerNif = 'B12345678';
  const issuerAddress = 'C/ Principal 14, 44001 Teruel';

  // Cadena fiscal emitida: F2026-1 -> F2026-2 -> FS2026-1
  const inv1IssueDate = new Date('2026-02-01T10:15:00.000Z');
  const inv1Hash = computeVerifactuHash({
    issuerNif,
    seriesCode: 'F2026',
    sequenceNumber: 1,
    issueDateIso: inv1IssueDate.toISOString(),
    invoiceType: InvoiceType.ORDINARIA,
    taxAmount: 13.65,
    totalAmount: 78.65,
    previousHash: null,
    timestampIso: inv1IssueDate.toISOString(),
  });
  const inv1Qr = buildVerifactuQrUrl({
    nif: issuerNif,
    seriesCode: 'F2026',
    sequenceNumber: 1,
    issueDateIso: inv1IssueDate.toISOString(),
    totalAmount: 78.65,
  });

  const inv2IssueDate = new Date('2026-03-01T11:00:00.000Z');
  const inv2Hash = computeVerifactuHash({
    issuerNif,
    seriesCode: 'F2026',
    sequenceNumber: 2,
    issueDateIso: inv2IssueDate.toISOString(),
    invoiceType: InvoiceType.ORDINARIA,
    taxAmount: 81.9,
    totalAmount: 471.9,
    previousHash: inv1Hash.hash,
    timestampIso: inv2IssueDate.toISOString(),
  });
  const inv2Qr = buildVerifactuQrUrl({
    nif: issuerNif,
    seriesCode: 'F2026',
    sequenceNumber: 2,
    issueDateIso: inv2IssueDate.toISOString(),
    totalAmount: 471.9,
  });

  const inv3IssueDate = new Date('2026-04-05T17:30:00.000Z');
  const inv3Hash = computeVerifactuHash({
    issuerNif,
    seriesCode: 'FS2026',
    sequenceNumber: 1,
    issueDateIso: inv3IssueDate.toISOString(),
    invoiceType: InvoiceType.SIMPLIFICADA,
    taxAmount: 7.56,
    totalAmount: 43.56,
    previousHash: inv2Hash.hash,
    timestampIso: inv3IssueDate.toISOString(),
  });
  const inv3Qr = buildVerifactuQrUrl({
    nif: issuerNif,
    seriesCode: 'FS2026',
    sequenceNumber: 1,
    issueDateIso: inv3IssueDate.toISOString(),
    totalAmount: 43.56,
  });

  // Presupuesto P2026-1 (borrador fuera de cadena fiscal emitida)
  const quoteIssueDate = new Date('2026-05-20T09:00:00.000Z');
  const quoteHash = computeVerifactuHash({
    issuerNif,
    seriesCode: 'P2026',
    sequenceNumber: 1,
    issueDateIso: quoteIssueDate.toISOString(),
    invoiceType: InvoiceType.PRESUPUESTO,
    taxAmount: 147.0,
    totalAmount: 847.0,
    previousHash: null,
    timestampIso: quoteIssueDate.toISOString(),
  });
  const quoteQr = buildVerifactuQrUrl({
    nif: issuerNif,
    seriesCode: 'P2026',
    sequenceNumber: 1,
    issueDateIso: quoteIssueDate.toISOString(),
    totalAmount: 847.0,
  });

  const seededInvoices = [
    {
      id: '00000000-0000-4000-f300-000000000001',
      seriesId: seriesF2026.id,
      sequenceNumber: 1,
      invoiceNumber: 'F2026-1',
      invoiceType: InvoiceType.ORDINARIA,
      status: InvoiceStatus.ISSUED,
      clientId: demoClientJavier?.id ?? null,
      venueId: venueByCode['ENTRENAR_T']!,
      issueDate: inv1IssueDate,
      dueDate: new Date('2026-02-15'),
      recipientName: 'Javier Ruiz Cliente',
      recipientNif: '18999111Z',
      recipientAddress: 'Teruel',
      subtotal: 65.0,
      taxTotal: 13.65,
      totalAmount: 78.65,
      notes: 'Cuota Mensual Entrenamientos Grupales ENTRENAR-T',
      verifactuPrevHash: null,
      verifactuHash: inv1Hash.hash,
      verifactuTimestamp: inv1IssueDate,
      verifactuQrPayload: inv1Qr,
      verifactuStatus: 'VERIFIED_LOCAL',
      lines: [
        {
          id: '00000000-0000-4000-f310-000000000001',
          lineOrder: 1,
          serviceId: serviceBySlug['entrenar-t-grupales'] ?? null,
          description: 'Cuota Mensual Entrenamientos Grupales ENTRENAR-T',
          quantity: 1,
          unitPrice: 65.0,
          discountPercent: 0,
          taxRate: 21.0,
          subtotal: 65.0,
          taxAmount: 13.65,
          totalAmount: 78.65,
        },
      ],
    },
    {
      id: '00000000-0000-4000-f300-000000000002',
      seriesId: seriesF2026.id,
      sequenceNumber: 2,
      invoiceNumber: 'F2026-2',
      invoiceType: InvoiceType.ORDINARIA,
      status: InvoiceStatus.ISSUED,
      clientId: demoClientJavier?.id ?? null,
      venueId: venueByCode['ENTRENAR_T']!,
      issueDate: inv2IssueDate,
      dueDate: new Date('2026-03-15'),
      recipientName: 'Javier Ruiz Cliente',
      recipientNif: '18999111Z',
      recipientAddress: 'Teruel',
      subtotal: 390.0,
      taxTotal: 81.9,
      totalAmount: 471.9,
      notes: 'Bono 10 Sesiones Entrenamientos Individuales',
      verifactuPrevHash: inv1Hash.hash,
      verifactuHash: inv2Hash.hash,
      verifactuTimestamp: inv2IssueDate,
      verifactuQrPayload: inv2Qr,
      verifactuStatus: 'VERIFIED_LOCAL',
      lines: [
        {
          id: '00000000-0000-4000-f310-000000000002',
          lineOrder: 1,
          serviceId: serviceBySlug['entrenar-t-individuales'] ?? null,
          description: 'Bono 10 Sesiones Entrenamientos Individuales',
          quantity: 1,
          unitPrice: 390.0,
          discountPercent: 0,
          taxRate: 21.0,
          subtotal: 390.0,
          taxAmount: 81.9,
          totalAmount: 471.9,
        },
      ],
    },
    {
      id: '00000000-0000-4000-f300-000000000003',
      seriesId: seriesFS2026.id,
      sequenceNumber: 1,
      invoiceNumber: 'FS2026-1',
      invoiceType: InvoiceType.SIMPLIFICADA,
      status: InvoiceStatus.ISSUED,
      clientId: guardianProfile.id,
      venueId: venueByCode['SAN_JULIAN']!,
      issueDate: inv3IssueDate,
      dueDate: null,
      recipientName: 'María Sánchez López',
      recipientNif: '18765432B',
      recipientAddress: 'Av. Aragón 28, 3ºB, Teruel',
      subtotal: 36.0,
      taxTotal: 7.56,
      totalAmount: 43.56,
      notes: 'Ticket simplificado Cuota Pilates San Julián',
      verifactuPrevHash: inv2Hash.hash,
      verifactuHash: inv3Hash.hash,
      verifactuTimestamp: inv3IssueDate,
      verifactuQrPayload: inv3Qr,
      verifactuStatus: 'VERIFIED_LOCAL',
      lines: [
        {
          id: '00000000-0000-4000-f310-000000000003',
          lineOrder: 1,
          serviceId: serviceBySlug['san-julian-pilates'] ?? null,
          description: 'Cuota Mensual Pilates Centro Cultural San Julián',
          quantity: 1,
          unitPrice: 36.0,
          discountPercent: 0,
          taxRate: 21.0,
          subtotal: 36.0,
          taxAmount: 7.56,
          totalAmount: 43.56,
        },
      ],
    },
    {
      id: '00000000-0000-4000-f300-000000000004',
      seriesId: seriesP2026.id,
      sequenceNumber: 1,
      invoiceNumber: 'P2026-1',
      invoiceType: InvoiceType.PRESUPUESTO,
      status: InvoiceStatus.DRAFT,
      clientId: institutionProfile.id,
      venueId: venueByCode['OCASIONALES']!,
      issueDate: quoteIssueDate,
      dueDate: new Date('2026-06-20'),
      recipientName: 'Colegio Público Ensanche Teruel',
      recipientNif: 'Q4468001B',
      recipientAddress: 'C/ Joaquín Arnau 12, 44001 Teruel',
      subtotal: 700.0,
      taxTotal: 147.0,
      totalAmount: 847.0,
      notes: 'Presupuesto Jornada Multideporte Escolar (2 sesiones + 4 monitores + material)',
      verifactuPrevHash: null,
      verifactuHash: quoteHash.hash,
      verifactuTimestamp: quoteIssueDate,
      verifactuQrPayload: quoteQr,
      verifactuStatus: 'DRAFT_QUOTE',
      lines: [
        {
          id: '00000000-0000-4000-f310-000000000004',
          lineOrder: 1,
          serviceId: serviceBySlug['eventos-institucionales'] ?? null,
          description: 'Jornada Deportiva Escolar (4 monitores y material incluido)',
          quantity: 2,
          unitPrice: 350.0,
          discountPercent: 0,
          taxRate: 21.0,
          subtotal: 700.0,
          taxAmount: 147.0,
          totalAmount: 847.0,
        },
      ],
    },
  ];

  let prevFiscalEventHash: string | null = null;
  let fiscalSeq = 1;
  for (const inv of seededInvoices) {
    await prisma.invoice.upsert({
      where: { id: inv.id },
      update: {},
      create: {
        id: inv.id,
        seriesId: inv.seriesId,
        sequenceNumber: inv.sequenceNumber,
        invoiceNumber: inv.invoiceNumber,
        invoiceType: inv.invoiceType,
        status: inv.status,
        clientId: inv.clientId,
        venueId: inv.venueId,
        issueDate: inv.issueDate,
        dueDate: inv.dueDate,
        issuerName,
        issuerNif,
        issuerAddress,
        recipientName: inv.recipientName,
        recipientNif: inv.recipientNif,
        recipientAddress: inv.recipientAddress,
        subtotal: inv.subtotal,
        taxTotal: inv.taxTotal,
        totalAmount: inv.totalAmount,
        notes: inv.notes,
        verifactuPrevHash: inv.verifactuPrevHash,
        verifactuHash: inv.verifactuHash,
        verifactuTimestamp: inv.verifactuTimestamp,
        verifactuQrPayload: inv.verifactuQrPayload,
        verifactuStatus: inv.verifactuStatus,
        createdByUserId: userByEmail['direccion@entrenar-t.es']!,
      },
    });

    for (const line of inv.lines) {
      await prisma.invoiceLine.upsert({
        where: { id: line.id },
        update: {},
        create: {
          id: line.id,
          invoiceId: inv.id,
          lineOrder: line.lineOrder,
          serviceId: line.serviceId,
          description: line.description,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          discountPercent: line.discountPercent,
          taxRate: line.taxRate,
          subtotal: line.subtotal,
          taxAmount: line.taxAmount,
          totalAmount: line.totalAmount,
        },
      });
    }

    const eventType = inv.invoiceType === InvoiceType.PRESUPUESTO ? 'QUOTE_CREATED' : 'INVOICE_ISSUED';
    const eventPayload = {
      invoiceNumber: inv.invoiceNumber,
      invoiceType: inv.invoiceType,
      totalAmount: inv.totalAmount,
      verifactuHash: inv.verifactuHash,
    };
    const eventHash = createHash('sha256')
      .update([inv.id, eventType, JSON.stringify(eventPayload), prevFiscalEventHash ?? 'GENESIS'].join('|'))
      .digest('hex')
      .toUpperCase();

    await prisma.fiscalEventLog.upsert({
      where: { id: `00000000-0000-4000-f320-00000000000${fiscalSeq}` },
      update: {},
      create: {
        id: `00000000-0000-4000-f320-00000000000${fiscalSeq}`,
        invoiceId: inv.id,
        eventType,
        eventPayload,
        prevEventHash: prevFiscalEventHash,
        eventHash,
        actorUserId: userByEmail['direccion@entrenar-t.es']!,
      },
    });

    prevFiscalEventHash = eventHash;
    fiscalSeq++;
  }

  // Coherencia de InvoiceSeries.nextSequence (F2026 -> 3, FS2026 -> 2, P2026 -> 2)
  if (seriesF2026.nextSequence < 3) {
    await prisma.invoiceSeries.update({ where: { id: seriesF2026.id }, data: { nextSequence: 3 } });
  }
  if (seriesFS2026.nextSequence < 2) {
    await prisma.invoiceSeries.update({ where: { id: seriesFS2026.id }, data: { nextSequence: 2 } });
  }
  if (seriesP2026.nextSequence < 2) {
    await prisma.invoiceSeries.update({ where: { id: seriesP2026.id }, data: { nextSequence: 2 } });
  }

  // 4 Pagos (2 PAID CARD/BIZUM + 2 PENDING SEPA_DIRECT_DEBIT vinculados a clientes con IBAN y mandato SEPA)
  const paymentsData = [
    {
      id: '00000000-0000-4000-f400-000000000001',
      invoiceId: '00000000-0000-4000-f300-000000000001',
      clientId: demoClientJavier?.id ?? guardianProfile.id,
      membershipId: '00000000-0000-4000-a000-000000000101',
      amount: 78.65,
      method: PaymentMethod.CARD,
      status: PaymentStatus.PAID,
      reference: 'TPV-2026-0001',
      paidAt: new Date('2026-02-01T10:20:00Z'),
      notes: 'Cobro TPV recepción.',
    },
    {
      id: '00000000-0000-4000-f400-000000000002',
      invoiceId: '00000000-0000-4000-f300-000000000003',
      clientId: guardianProfile.id,
      membershipId: null,
      amount: 43.56,
      method: PaymentMethod.BIZUM,
      status: PaymentStatus.PAID,
      reference: 'BIZ-2026-0405',
      paidAt: new Date('2026-04-05T17:35:00Z'),
      notes: 'Cobro Bizum Pilates San Julián.',
    },
    {
      id: '00000000-0000-4000-f400-000000000003',
      invoiceId: '00000000-0000-4000-f300-000000000002',
      clientId: demoClientJavier?.id ?? guardianProfile.id,
      membershipId: '00000000-0000-4000-a000-000000000101',
      amount: 471.9,
      method: PaymentMethod.SEPA_DIRECT_DEBIT,
      status: PaymentStatus.PENDING,
      reference: 'REC-SEPA-2026-001',
      paidAt: null,
      notes: 'Recibo domiciliado pendiente de inclusión en remesa SEPA.',
    },
    {
      id: '00000000-0000-4000-f400-000000000004',
      invoiceId: null,
      clientId: guardianProfile.id,
      membershipId: '00000000-0000-4000-a000-000000000102',
      amount: 115.0,
      method: PaymentMethod.SEPA_DIRECT_DEBIT,
      status: PaymentStatus.PENDING,
      reference: 'REC-SEPA-2026-002',
      paidAt: null,
      notes: 'Cuota trimestral Natación Niños (Leo García) pendiente de remesa SEPA.',
    },
  ];

  for (const p of paymentsData) {
    await prisma.payment.upsert({
      where: { id: p.id },
      update: {
        invoiceId: p.invoiceId,
        clientId: p.clientId,
        membershipId: p.membershipId,
        amount: p.amount,
        method: p.method,
        status: p.status,
        reference: p.reference,
        paidAt: p.paidAt,
        notes: p.notes,
        recordedByUserId: userByEmail['recepcion@entrenar-t.es']!,
      },
      create: {
        ...p,
        recordedByUserId: userByEmail['recepcion@entrenar-t.es']!,
      },
    });
  }

  // 16. Piloto Automático (8 Reglas de Gimnasio) y 4 NotificationLog Demo Iniciales
  const automationRulesData = [
    {
      code: 'CLASS_REMINDER_24H',
      name: 'Recordatorio de Clase 24h',
      description: 'Envía aviso automático antes de cada sesión reservada para reducir el absentismo (no-show).',
      category: 'OPERACIONES',
      trigger: NotificationTrigger.CLASS_REMINDER_24H,
      channels: [NotificationChannel.WHATSAPP, NotificationChannel.EMAIL],
      isEnabled: true,
      scheduleLabel: 'Cada hora',
      configJson: { hoursBefore: 24 },
      subjectTemplate: 'Recordatorio de tu próxima sesión: {{serviceName}} | ENTRENAR-T',
      bodyTemplate:
        'Hola {{firstName}}, te recordamos tu sesión de {{serviceName}} en {{venueName}} prevista para el {{date}}. Presenta tu pase QR ({{qrToken}}) al llegar.',
    },
    {
      code: 'MEMBERSHIP_EXPIRING',
      name: 'Renovación de Cuotas y Bonos',
      description: 'Detecta cuotas próximas a vencer o bonos con pocas sesiones restantes para anticipar la renovación.',
      category: 'RETENCION',
      trigger: NotificationTrigger.MEMBERSHIP_EXPIRING,
      channels: [NotificationChannel.EMAIL, NotificationChannel.WHATSAPP],
      isEnabled: true,
      scheduleLabel: 'Diario 09:00',
      configJson: { daysBeforeExpiry: 7, minRemainingSessions: 2 },
      subjectTemplate: 'Tu cuota o bono en {{venueName}} está próximo a renovarse',
      bodyTemplate:
        'Hola {{firstName}}, tu suscripción de {{serviceName}} en {{venueName}} vence o se agota alrededor del {{date}}. Renueva en recepción o con tu código {{qrToken}} para mantener tu plaza.',
    },
    {
      code: 'PAYMENT_OVERDUE_REMINDER',
      name: 'Aviso de Recibo / Cobro Pendiente',
      description: 'Notifica automáticamente recibos pendientes o vencidos antes del envío de remesa SEPA.',
      category: 'TESORERIA',
      trigger: NotificationTrigger.PAYMENT_OVERDUE_REMINDER,
      channels: [NotificationChannel.EMAIL, NotificationChannel.WHATSAPP],
      isEnabled: true,
      scheduleLabel: 'Diario 10:00',
      configJson: { graceDays: 1 },
      subjectTemplate: 'Recordatorio de pago pendiente ({{amount}} €) | ENTRENAR-T',
      bodyTemplate:
        'Hola {{firstName}}, consta un recibo pendiente de {{amount}} € en {{venueName}} con fecha {{date}}. Si ya lo has abonado o domicilias por SEPA, ignora este aviso.',
    },
    {
      code: 'INACTIVE_CLIENT_WINBACK',
      name: 'Recuperación de Socios Inactivos',
      description: 'Detecta socios activos sin asistencia ni reserva reciente para invitarles a retomar sus entrenamientos.',
      category: 'RETENCION',
      trigger: NotificationTrigger.INACTIVE_CLIENT_WINBACK,
      channels: [NotificationChannel.WHATSAPP],
      isEnabled: true,
      scheduleLabel: 'Lunes 10:00',
      configJson: { inactiveDays: 14 },
      subjectTemplate: '¡Te echamos de menos en {{venueName}}!',
      bodyTemplate:
        '¡Hola {{firstName}}! Hace días que no te vemos por {{venueName}}. ¿Reservamos tu próxima sesión de {{serviceName}} esta semana? Tu pase QR es {{qrToken}}.',
    },
    {
      code: 'CLIENT_BIRTHDAY',
      name: 'Felicitación de Cumpleaños',
      description: 'Envía felicitación personalizada a los clientes que cumplen años dentro de la ventana configurada.',
      category: 'RETENCION',
      trigger: NotificationTrigger.CLIENT_BIRTHDAY,
      channels: [NotificationChannel.WHATSAPP, NotificationChannel.EMAIL],
      isEnabled: true,
      scheduleLabel: 'Diario 08:30',
      configJson: { windowDays: 7 },
      subjectTemplate: '¡Feliz cumpleaños, {{firstName}}! Regalo ENTRENAR-T',
      bodyTemplate:
        '¡Muchas felicidades {{firstName}}! Todo el equipo de ENTRENAR-T ({{venueName}}) te desea un gran día y te regala una sesión de invitación para compartir. Ref: {{qrToken}}.',
    },
    {
      code: 'STALE_DEMAND_FOLLOWUP',
      name: 'Seguimiento de Solicitudes Sin Responder',
      description: 'Recuerda al interesado o solicita confirmación en demandas estancadas en CONSULTA o LISTA_ESPERA.',
      category: 'CAPTACION',
      trigger: NotificationTrigger.STALE_DEMAND_FOLLOWUP,
      channels: [NotificationChannel.WHATSAPP, NotificationChannel.EMAIL],
      isEnabled: true,
      scheduleLabel: 'Diario 11:00',
      configJson: { staleHours: 48 },
      subjectTemplate: 'Seguimiento de tu solicitud en {{serviceName}} | ENTRENAR-T',
      bodyTemplate:
        'Hola {{firstName}}, seguimos revisando tu solicitud para {{serviceName}} en {{venueName}} recibida el {{date}}. Respóndenos si deseas confirmar horario o resolver dudas.',
    },
    {
      code: 'HR_CERT_EXPIRING',
      name: 'Caducidad de Certificados RRHH',
      description: 'Avisa a dirección y al trabajador cuando caduca el Certificado de Delitos Sexuales o Socorrismo.',
      category: 'RRHH',
      trigger: NotificationTrigger.HR_ALERT,
      channels: [NotificationChannel.EMAIL, NotificationChannel.WHATSAPP],
      isEnabled: true,
      scheduleLabel: 'Semanal Lunes',
      configJson: { daysBeforeExpiry: 30 },
      subjectTemplate: 'Aviso RRHH: documentación próxima a caducar ({{date}})',
      bodyTemplate:
        'Hola {{firstName}}, tu documento laboral obligatorio en {{venueName}} vence el {{date}}. Por favor, sube la renovación en el Portal RRHH.',
    },
    {
      code: 'HR_MISSING_CLOCK_OUT',
      name: 'Cierre de Fichaje Pendiente (ITSS)',
      description: 'Alerta cuando una jornada laboral abierta supera el umbral de horas sin registrar salida.',
      category: 'RRHH',
      trigger: NotificationTrigger.HR_ALERT,
      channels: [NotificationChannel.WHATSAPP, NotificationChannel.IN_APP],
      isEnabled: true,
      scheduleLabel: 'Diario 21:30',
      configJson: { openShiftHours: 8 },
      subjectTemplate: 'Recordatorio de fichaje de salida pendiente | ITSS',
      bodyTemplate:
        'Hola {{firstName}}, tienes una jornada iniciada en {{venueName}} el {{date}} sin registro de salida. Recuerda fichar al terminar o solicitar rectificación.',
    },
  ];

  const ruleByCode: Record<string, string> = {};
  for (const rule of automationRulesData) {
    const savedRule = await prisma.automationRule.upsert({
      where: { code: rule.code },
      update: {
        name: rule.name,
        description: rule.description,
        category: rule.category,
        trigger: rule.trigger,
        channels: rule.channels,
        scheduleLabel: rule.scheduleLabel,
        configJson: rule.configJson,
        subjectTemplate: rule.subjectTemplate,
        bodyTemplate: rule.bodyTemplate,
      },
      create: {
        ...rule,
        lastRunAt: now,
        lastRunCount: 1,
        totalSentCount: 1,
      },
    });
    ruleByCode[rule.code] = savedRule.id;
  }

  // 4 NotificationLog demo iniciales (2 EMAIL y 2 WHATSAPP, idempotentes por ID fijo)
  const demoLogsData = [
    {
      id: '00000000-0000-4000-f500-000000000001',
      serviceId: serviceBySlug['entrenar-t-grupales'] ?? null,
      demandId: null,
      clientId: demoClientJavier?.id ?? null,
      automationRuleId: ruleByCode['CLASS_REMINDER_24H'] ?? null,
      recipientUserId: userByEmail['cliente@entrenar-t.es'] ?? null,
      recipientEmail: 'cliente@entrenar-t.es',
      recipientPhone: '+34 600 100 004',
      channel: NotificationChannel.WHATSAPP,
      trigger: NotificationTrigger.CLASS_REMINDER_24H,
      subject: null,
      bodyRendered:
        'Hola Javier, te recordamos tu sesión de Entrenamientos Grupales en Centro de Entrenamiento Dirigido ENTRENAR-T prevista para hoy. Presenta tu pase QR (QR-ENTRENART-DEMO-CLIENTE-001) al llegar.',
      metadataJson: {
        deliveryMode: 'DEMO_SANDBOX',
        provider: 'WHATSAPP_SANDBOX',
        ruleCode: 'CLASS_REMINDER_24H',
        recipientName: 'Javier Ruiz Cliente',
      },
      status: 'DEMO_WHATSAPP_DELIVERED',
      sentAt: now,
    },
    {
      id: '00000000-0000-4000-f500-000000000002',
      serviceId: serviceBySlug['entrenar-t-individuales'] ?? null,
      demandId: null,
      clientId: demoClientJavier?.id ?? null,
      automationRuleId: ruleByCode['PAYMENT_OVERDUE_REMINDER'] ?? null,
      recipientUserId: userByEmail['cliente@entrenar-t.es'] ?? null,
      recipientEmail: 'cliente@entrenar-t.es',
      recipientPhone: '+34 600 100 004',
      channel: NotificationChannel.EMAIL,
      trigger: NotificationTrigger.PAYMENT_OVERDUE_REMINDER,
      subject: 'Recordatorio de pago pendiente (471.90 €) | ENTRENAR-T',
      bodyRendered:
        'Hola Javier, consta un recibo pendiente de 471.90 € en Centro de Entrenamiento Dirigido ENTRENAR-T correspondiente a la factura F2026-2. Se incluirá en la próxima remesa SEPA.',
      metadataJson: {
        deliveryMode: 'DEMO_SANDBOX',
        provider: 'SMTP_SANDBOX',
        ruleCode: 'PAYMENT_OVERDUE_REMINDER',
        recipientName: 'Javier Ruiz Cliente',
      },
      status: 'DEMO_EMAIL_DELIVERED',
      sentAt: now,
    },
    {
      id: '00000000-0000-4000-f500-000000000003',
      serviceId: serviceBySlug['los-planos-natacion-ninos'] ?? null,
      demandId: null,
      clientId: guardianProfile.id,
      automationRuleId: ruleByCode['MEMBERSHIP_EXPIRING'] ?? null,
      recipientUserId: null,
      recipientEmail: 'maria.sanchez@ejemplo.es',
      recipientPhone: '+34 611 222 333',
      channel: NotificationChannel.EMAIL,
      trigger: NotificationTrigger.MEMBERSHIP_EXPIRING,
      subject: 'Tu cuota o bono en Piscina Municipal Los Planos está próximo a renovarse',
      bodyRendered:
        'Hola María, el curso trimestral de Natación Niños (Leo García) en Piscina Municipal Los Planos finaliza próximamente. Confirma renovación para conservar el turno.',
      metadataJson: {
        deliveryMode: 'DEMO_SANDBOX',
        provider: 'SMTP_SANDBOX',
        ruleCode: 'MEMBERSHIP_EXPIRING',
        recipientName: 'María Sánchez López',
      },
      status: 'DEMO_EMAIL_DELIVERED',
      sentAt: now,
    },
    {
      id: '00000000-0000-4000-f500-000000000004',
      serviceId: serviceBySlug['oposiciones-pruebas-fisicas'] ?? null,
      demandId: '00000000-0000-4000-b000-000000000201',
      clientId: null,
      automationRuleId: ruleByCode['STALE_DEMAND_FOLLOWUP'] ?? null,
      recipientUserId: null,
      recipientEmail: 'marcos.beltran@ejemplo.es',
      recipientPhone: '+34 633 111 222',
      channel: NotificationChannel.WHATSAPP,
      trigger: NotificationTrigger.STALE_DEMAND_FOLLOWUP,
      subject: null,
      bodyRendered:
        'Hola Marcos, seguimos revisando tu solicitud para Preparación de oposiciones en Lugar Variable. Respóndenos si deseas concertar valoración inicial de marcas.',
      metadataJson: {
        deliveryMode: 'DEMO_SANDBOX',
        provider: 'WHATSAPP_SANDBOX',
        ruleCode: 'STALE_DEMAND_FOLLOWUP',
        recipientName: 'Marcos Beltrán Gil',
      },
      status: 'DEMO_WHATSAPP_DELIVERED',
      sentAt: now,
    },
  ];

  for (const log of demoLogsData) {
    await prisma.notificationLog.upsert({
      where: { id: log.id },
      update: {},
      create: log,
    });
  }

  console.log('Seed completado con éxito: 5 sedes, 11 servicios, 6 usuarios RBAC, convenio 2026, festivos, 4 series, 4 formularios, 6 planes, 9 plantillas, CRM, 3 demandas, 6 grupos, 12 sesiones, reservas, fichajes SHA-256, RRHH, 4 proveedores, 6 gastos, 4 facturas VERI*FACTU, 4 pagos, 8 automatizaciones y 4 logs demo.');
}

main()
  .catch((error) => {
    console.error('Error ejecutando seed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
