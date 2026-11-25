export type Role =
  | 'SUPER_ADMIN'
  | 'ADMIN_RECEPCION'
  | 'TRABAJADOR'
  | 'CLIENTE'
  | 'INSPECTOR_LABORAL';

export type VenueType =
  | 'TRAINING_CENTER'
  | 'VARIABLE_LOCATION'
  | 'MUNICIPAL_POOL'
  | 'CULTURAL_CENTER'
  | 'INSTITUTIONAL_EXTERNAL';

export type ClientType = 'INDIVIDUAL' | 'MINOR' | 'SPECIAL_NEEDS' | 'INSTITUTION';

export type DemandStatus =
  | 'CONSULTA'
  | 'PENDIENTE_REVISION'
  | 'LISTA_ESPERA'
  | 'PENDIENTE_DOCUMENTACION_PAGO'
  | 'CONFIRMADO'
  | 'ACTIVO'
  | 'BAJA';

export type DocumentSource =
  | 'DIGITAL_SIGNATURE_CANVAS'
  | 'SCANNED_PAPER'
  | 'ADMIN_UPLOAD'
  | 'CLIENT_UPLOAD';

export type DocumentCategory =
  | 'ALTA_INSCRIPCION'
  | 'CONSENTIMIENTO_MENOR'
  | 'AUTORIZACION_MEDICA_RGPD'
  | 'MANDATO_SEPA'
  | 'NORMATIVA_INSTALACION'
  | 'JUSTIFICANTE_PAGO'
  | 'OTRO';

export type DocumentStatus =
  | 'PENDIENTE'
  | 'FIRMADO'
  | 'VERIFICADO'
  | 'RECHAZADO'
  | 'CADUCADO';

export type MembershipType =
  | 'CUOTA_MENSUAL'
  | 'CUOTA_TRIMESTRAL'
  | 'CUOTA_ANUAL'
  | 'BONO_SESIONES'
  | 'CURSO_TEMPORADA'
  | 'EVENTO_PUNTUAL';

export type MembershipStatus =
  | 'ACTIVA'
  | 'CONGELADA'
  | 'PENDIENTE_PAGO'
  | 'AGOTADA'
  | 'CADUCADA'
  | 'BAJA';

export type NotificationChannel = 'EMAIL' | 'WHATSAPP' | 'SMS' | 'IN_APP';

export type NotificationTrigger =
  | 'DEMAND_RECEIVED'
  | 'DEMAND_WAITLIST'
  | 'DEMAND_MISSING_DATA'
  | 'DEMAND_DOCS_PENDING'
  | 'DEMAND_CONFIRMED'
  | 'ACTIVITY_PRE_INFO'
  | 'ACTIVITY_DURING_INFO'
  | 'ACTIVITY_POST_INFO'
  | 'WAITLIST_PROMOTED'
  | 'BOOKING_CONFIRMED'
  | 'BOOKING_CANCELLED'
  | 'MEMBERSHIP_EXPIRING'
  | 'INVOICE_ISSUED'
  | 'HR_ALERT'
  | 'CLIENT_WELCOME'
  | 'CLASS_REMINDER_24H'
  | 'PAYMENT_OVERDUE_REMINDER'
  | 'PAYMENT_RECEIVED'
  | 'INACTIVE_CLIENT_WINBACK'
  | 'CLIENT_BIRTHDAY'
  | 'STALE_DEMAND_FOLLOWUP';

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string | null;
  role: Role;
  isActive: boolean;
  lastLoginAt?: string | null;
}

export interface VenueBusinessRules {
  allowsWalkIn?: boolean;
  requiresPriorBooking?: boolean;
  variableLocationNotice?: boolean;
  municipalAccessControl?: boolean;
  externalBillingEntity?: boolean;
  defaultCancellationHours?: number;
  notes?: string;
}

export interface Venue {
  id: string;
  code: string;
  name: string;
  slug: string;
  type: VenueType;
  colorHex: string;
  address?: string | null;
  city?: string | null;
  description?: string | null;
  businessRules: VenueBusinessRules;
  publicFormSlug: string;
  isActive: boolean;
  sortOrder: number;
  services?: Service[];
  _count?: {
    services: number;
  };
}

export interface Service {
  id: string;
  venueId: string;
  code: string;
  name: string;
  slug: string;
  description?: string | null;
  targetAudience?: string | null;
  defaultCapacity: number;
  durationMinutes: number;
  basePrice: number;
  taxRate: number;
  cancellationHours: number;
  requiresMedicalInfo: boolean;
  requiresLegalGuardian: boolean;
  publicFormSlug: string;
  qrCodeUrl?: string | null;
  isActive: boolean;
  sortOrder: number;
  venue?: Pick<Venue, 'id' | 'code' | 'name' | 'slug' | 'colorHex' | 'type'>;
}

export interface AuthResponse {
  user: User;
  accessToken: string;
  refreshToken: string;
}

export interface InspectionSummary {
  generatedAt: string;
  companyName: string;
  cif: string;
  collectiveAgreement: string;
  retentionYears: number;
  totalEmployees: number;
  activeTimeEntriesToday: number;
  pendingRectifications: number;
  openHrAlerts: number;
  readOnlyNotice: string;
}

export type CreateVenuePayload = {
  code: string;
  name: string;
  slug: string;
  type: VenueType;
  colorHex: string;
  address?: string;
  city?: string;
  description?: string;
  businessRules?: VenueBusinessRules;
  publicFormSlug: string;
  isActive?: boolean;
  sortOrder?: number;
};

export type UpdateVenuePayload = Partial<CreateVenuePayload>;

export type CreateServicePayload = {
  venueId: string;
  code: string;
  name: string;
  slug: string;
  description?: string;
  targetAudience?: string;
  defaultCapacity: number;
  durationMinutes: number;
  basePrice: number;
  taxRate: number;
  cancellationHours: number;
  requiresMedicalInfo: boolean;
  requiresLegalGuardian: boolean;
  publicFormSlug: string;
  isActive?: boolean;
  sortOrder?: number;
};

export type UpdateServicePayload = Partial<CreateServicePayload>;

// ============================================================================
// FASE 2: FORMULARIOS DINÁMICOS, DEMANDAS, NOTIFICACIONES Y CRM
// ============================================================================

export type FormFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'date'
  | 'select'
  | 'checkbox'
  | 'radio'
  | 'email'
  | 'phone';

export interface FormFieldDefinition {
  id?: string;
  name: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  options?: Array<string | { label: string; value: string }>;
  placeholder?: string;
  helpText?: string;
  rgpdProtected?: boolean;
  isGdprMedical?: boolean;
  order?: number;
}

export interface FormSchemaJson {
  requiresLegalGuardian?: boolean;
  requiresMedicalInfo?: boolean;
  requiresInstitutionData?: boolean;
  fields: FormFieldDefinition[];
}

export interface FormTemplate {
  id: string;
  venueId?: string | null;
  serviceId?: string | null;
  code: string;
  name: string;
  description?: string | null;
  version: number;
  schemaJson: FormSchemaJson;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
  venue?: Pick<Venue, 'id' | 'code' | 'name' | 'colorHex'> | null;
  service?: Pick<Service, 'id' | 'code' | 'name' | 'publicFormSlug'> | null;
}

export interface DemandStatusHistory {
  id: string;
  demandId: string;
  fromStatus?: DemandStatus | null;
  toStatus: DemandStatus;
  changedByUserId?: string | null;
  notes?: string | null;
  createdAt: string;
  changedByUser?: Pick<User, 'id' | 'firstName' | 'lastName' | 'role'> | null;
}

export interface DemandSubmission {
  id: string;
  venueId: string;
  serviceId: string;
  formTemplateId?: string | null;
  clientProfileId?: string | null;
  status: DemandStatus;
  applicantFirstName: string;
  applicantLastName: string;
  applicantEmail: string;
  applicantPhone?: string | null;
  applicantDni?: string | null;
  isMinor: boolean;
  guardianName?: string | null;
  guardianDni?: string | null;
  guardianPhone?: string | null;
  guardianEmail?: string | null;
  institutionName?: string | null;
  institutionCif?: string | null;
  hasMedicalNotes: boolean;
  answersJson: Record<string, string | number | boolean>;
  internalNotes?: string | null;
  assignedToUserId?: string | null;
  submittedAt: string;
  createdAt: string;
  updatedAt?: string;
  venue?: Pick<Venue, 'id' | 'code' | 'name' | 'colorHex'>;
  service?: Pick<
    Service,
    'id' | 'code' | 'name' | 'publicFormSlug' | 'requiresLegalGuardian' | 'requiresMedicalInfo'
  >;
  formTemplate?: Pick<FormTemplate, 'id' | 'code' | 'name' | 'schemaJson'> | null;
  statusHistory?: DemandStatusHistory[];
  notificationLogs?: NotificationLog[];
  clientProfile?: Pick<ClientProfile, 'id' | 'firstName' | 'lastName' | 'qrAccessToken'> | null;
}

export interface ServiceNotificationTemplate {
  id: string;
  serviceId: string;
  trigger: NotificationTrigger;
  channel: NotificationChannel;
  subject?: string | null;
  bodyTemplate: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
  service?: Pick<Service, 'id' | 'code' | 'name' | 'venueId'>;
}

export interface NotificationLog {
  id: string;
  serviceId?: string | null;
  demandId?: string | null;
  clientId?: string | null;
  automationRuleId?: string | null;
  recipientUserId?: string | null;
  recipientEmail?: string | null;
  recipientPhone?: string | null;
  channel: NotificationChannel;
  trigger: NotificationTrigger;
  subject?: string | null;
  bodyRendered: string;
  status: string;
  errorMessage?: string | null;
  metadataJson?: Record<string, unknown> | null;
  sentAt?: string | null;
  createdAt: string;
  whatsappUrl?: string;
  service?: Pick<Service, 'id' | 'name' | 'code'> | null;
  client?: Pick<
    ClientProfile,
    'id' | 'firstName' | 'lastName' | 'email' | 'phone' | 'qrAccessToken'
  > | null;
  automationRule?: Pick<AutomationRule, 'id' | 'code' | 'name' | 'category'> | null;
}

export interface ClientDocument {
  id: string;
  clientId: string;
  demandId?: string | null;
  title: string;
  category: DocumentCategory;
  source: DocumentSource;
  status: DocumentStatus;
  fileUrl?: string | null;
  signatureDataUrl?: string | null;
  signedByName?: string | null;
  signedAt?: string | null;
  verifiedByUserId?: string | null;
  verifiedAt?: string | null;
  expiresAt?: string | null;
  notes?: string | null;
  createdAt: string;
}

export interface MembershipPlan {
  id: string;
  venueId?: string | null;
  serviceId?: string | null;
  code: string;
  name: string;
  description?: string | null;
  type: MembershipType;
  price: number;
  taxRate: number;
  durationDays?: number | null;
  sessionCredits?: number | null;
  allowsFreeze: boolean;
  isActive: boolean;
  service?: Pick<Service, 'id' | 'name' | 'venueId'> | null;
}

export interface ClientMembership {
  id: string;
  clientId: string;
  planId: string;
  venueId?: string | null;
  status: MembershipStatus;
  startDate: string;
  endDate?: string | null;
  totalSessions?: number | null;
  remainingSessions?: number | null;
  frozenFrom?: string | null;
  frozenUntil?: string | null;
  freezeReason?: string | null;
  autoRenew: boolean;
  notes?: string | null;
  plan?: MembershipPlan;
  venue?: Pick<Venue, 'id' | 'name' | 'colorHex'> | null;
}

export interface AccessCheckIn {
  id: string;
  clientId: string;
  venueId: string;
  membershipId?: string | null;
  qrTokenUsed?: string | null;
  checkedInAt: string;
  method: string;
  granted: boolean;
  denialReason?: string | null;
  venue?: Pick<Venue, 'id' | 'name' | 'colorHex'>;
  membership?: Pick<ClientMembership, 'id' | 'status' | 'remainingSessions'> | null;
}

export interface ClientProfile {
  id: string;
  userId?: string | null;
  clientType: ClientType;
  firstName: string;
  lastName: string;
  dniNie?: string | null;
  birthDate?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  postalCode?: string | null;
  guardianId?: string | null;
  guardianRelationship?: string | null;
  guardian?: Pick<ClientProfile, 'id' | 'firstName' | 'lastName' | 'dniNie' | 'phone' | 'email'> | null;
  dependents?: Array<Pick<ClientProfile, 'id' | 'firstName' | 'lastName' | 'birthDate' | 'clientType'>>;
  institutionName?: string | null;
  institutionCif?: string | null;
  contactPersonName?: string | null;
  medicalInfoProtected?: string | null;
  medicalConsentSignedAt?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  qrAccessToken: string;
  iban?: string | null;
  sepaMandateRef?: string | null;
  sepaMandateSignedAt?: string | null;
  notes?: string | null;
  isActive: boolean;
  createdAt?: string;
  documents?: ClientDocument[];
  memberships?: ClientMembership[];
  accessCheckIns?: AccessCheckIn[];
  demandSubmissions?: Array<Pick<DemandSubmission, 'id' | 'status' | 'submittedAt' | 'service'>>;
}

export interface PublicFormResponse {
  service: Service;
  venue: Venue;
  formTemplate: FormTemplate | null;
  publicUrl: string;
  qrDataUrl?: string;
}

export interface PublicSubmitPayload {
  applicantFirstName: string;
  applicantLastName: string;
  applicantEmail: string;
  applicantPhone?: string;
  applicantDni?: string;
  isMinor?: boolean;
  guardianName?: string;
  guardianDni?: string;
  guardianPhone?: string;
  guardianEmail?: string;
  institutionName?: string;
  institutionCif?: string;
  hasMedicalNotes?: boolean;
  answersJson: Record<string, string | number | boolean>;
}

// ============================================================================
// FASE 3: CALENDARIO, GRUPOS, SESIONES, RESERVAS Y VISTA MONITOR
// ============================================================================

export type BookingStatus =
  | 'RESERVADA'
  | 'LISTA_ESPERA'
  | 'ASISTIDA'
  | 'NO_SHOW'
  | 'CANCELADA_A_TIEMPO'
  | 'CANCELADA_TARDIA';

export interface InstructorSummary {
  id: string;
  userId: string;
  employeeCode: string;
  jobTitle: string;
  primaryVenueId?: string | null;
  user: Pick<User, 'id' | 'firstName' | 'lastName' | 'email' | 'phone'>;
}

export interface ActivityGroup {
  id: string;
  venueId: string;
  serviceId: string;
  instructorId?: string | null;
  code: string;
  name: string;
  level?: string | null;
  maxCapacity: number;
  dayOfWeek: number; // 1 = Lunes .. 7 = Domingo
  startTime: string;
  endTime: string;
  validFrom: string;
  validUntil?: string | null;
  isActive: boolean;
  venue?: Pick<Venue, 'id' | 'code' | 'name' | 'colorHex' | 'type'>;
  service?: Pick<Service, 'id' | 'code' | 'name' | 'cancellationHours' | 'durationMinutes'>;
  instructor?: InstructorSummary | null;
}

export interface Booking {
  id: string;
  sessionId: string;
  clientId: string;
  membershipId?: string | null;
  status: BookingStatus;
  waitlistPosition?: number | null;
  checkedInAt?: string | null;
  cancelledAt?: string | null;
  progressNote?: string | null;
  incidentNote?: string | null;
  createdAt: string;
  client?: Pick<
    ClientProfile,
    | 'id'
    | 'firstName'
    | 'lastName'
    | 'clientType'
    | 'phone'
    | 'email'
    | 'qrAccessToken'
    | 'medicalInfoProtected'
    | 'guardian'
  >;
  membership?: Pick<ClientMembership, 'id' | 'status' | 'remainingSessions' | 'plan'> | null;
  session?: ClassSession;
}

export interface ClassSession {
  id: string;
  venueId: string;
  serviceId: string;
  groupId?: string | null;
  instructorId?: string | null;
  title: string;
  startsAt: string;
  endsAt: string;
  capacity: number;
  isCancelled: boolean;
  cancellationReason?: string | null;
  notes?: string | null;
  venue?: Pick<Venue, 'id' | 'code' | 'name' | 'colorHex' | 'type'>;
  service?: Pick<
    Service,
    | 'id'
    | 'code'
    | 'name'
    | 'cancellationHours'
    | 'durationMinutes'
    | 'requiresLegalGuardian'
    | 'requiresMedicalInfo'
  >;
  group?: Pick<ActivityGroup, 'id' | 'code' | 'name' | 'level'> | null;
  instructor?: InstructorSummary | null;
  confirmedCount?: number;
  waitlistCount?: number;
  availableSpots?: number;
  bookings?: Booking[];
}

export interface CreateSessionPayload {
  venueId: string;
  serviceId: string;
  groupId?: string | null;
  instructorId?: string | null;
  title: string;
  startsAt: string;
  endsAt: string;
  capacity: number;
  notes?: string | null;
}

export interface CreateGroupPayload {
  venueId: string;
  serviceId: string;
  instructorId?: string | null;
  code: string;
  name: string;
  level?: string | null;
  maxCapacity: number;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  validFrom: string;
  validUntil?: string | null;
}

export interface CreateBookingPayload {
  sessionId: string;
  clientId?: string;
  membershipId?: string | null;
}

export interface UpdateAttendancePayload {
  status: 'ASISTIDA' | 'NO_SHOW' | 'RESERVADA';
  progressNote?: string | null;
  incidentNote?: string | null;
}

export interface CancelBookingResult {
  booking: Booking;
  promotedBooking: Booking | null;
  whatsappUrl?: string | null;
  policyResult?: 'CANCELADA_A_TIEMPO' | 'CANCELADA_TARDIA';
}

// ============================================================================
// FASE 4: CONTROL HORARIO INMUTABLE ITSS, CONVENIO, RRHH Y ALERTAS
// ============================================================================

export type TimeEntryType = 'CLOCK_IN' | 'CLOCK_OUT' | 'PAUSE_START' | 'PAUSE_END';

export type TimeEntryMethod =
  | 'WEB_PORTAL'
  | 'MOBILE_APP'
  | 'QR_TERMINAL'
  | 'ADMIN_RECTIFICATION';

export type RectificationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type WorkDayState = 'NOT_STARTED' | 'WORKING' | 'PAUSED' | 'FINISHED';

export type HolidayScope = 'NATIONAL' | 'AUTONOMIC' | 'LOCAL';

export type LeaveType =
  | 'VACACIONES'
  | 'ASUNTOS_PROPIOS'
  | 'BAJA_MEDICA'
  | 'PERMISO_RETRIBUIDO'
  | 'MATERNIDAD_PATERNIDAD'
  | 'EXCEDENCIA'
  | 'HOSPITALIZACION'
  | 'DEFUNCION'
  | 'CONCILIACION_FAMILIAR'
  | 'OTRO';

export type LeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export type HRAlertType =
  | 'SEX_OFFENDER_CERT_EXPIRING'
  | 'SEX_OFFENDER_CERT_EXPIRED'
  | 'LIFEGUARD_LICENSE_EXPIRING'
  | 'LIFEGUARD_LICENSE_EXPIRED'
  | 'OVERTIME_THRESHOLD'
  | 'REST_PERIOD_VIOLATION'
  | 'MISSING_CLOCK_OUT'
  | 'CONTRACT_EXPIRING'
  | 'MISSING_CLOCK_IN'
  | 'INCOHERENT_TIMESTAMP'
  | 'MISSING_MANDATORY_DOC'
  | 'DISCIPLINARY_NOTICE';

export type HRAlertSeverity = 'INFO' | 'WARNING' | 'CRITICAL';

export interface CollectiveAgreement {
  id: string;
  code: string;
  name: string;
  year: number;
  maxAnnualHours: number;
  maxWeeklyHours: number;
  minDailyRestHours: number;
  minWeeklyRestHours: number;
  annualVacationDays: number;
  personalDays: number;
  overtimeWarningRatio: number;
  rulesJson: {
    nightShiftStart?: string;
    nightShiftEnd?: string;
    maxOvertimeAnnualHours?: number;
    requiresDailyClockInOut?: boolean;
    paidLeaveLimits?: Record<string, number>;
  };
  isActive: boolean;
}

export interface PublicHoliday {
  id: string;
  agreementId?: string | null;
  date: string;
  name: string;
  scope: HolidayScope;
  regionCode?: string | null;
  city?: string | null;
  year: number;
}

export interface EmploymentVariation {
  id: string;
  employeeId: string;
  variationType: string;
  effectiveDate: string;
  previousValueJson?: Record<string, unknown> | null;
  newValueJson: Record<string, unknown>;
  reason?: string | null;
  createdAt: string;
}

export interface EmployeeSummary {
  id: string;
  userId: string;
  agreementId?: string | null;
  primaryVenueId?: string | null;
  employeeCode: string;
  dniNie: string;
  socialSecurityNumber?: string | null;
  jobTitle: string;
  contractType: string;
  weeklyHours: number;
  hireDate: string;
  terminationDate?: string | null;
  iban?: string | null;
  isActive: boolean;
  fullName?: string;
  user: Pick<User, 'id' | 'firstName' | 'lastName' | 'email' | 'phone' | 'role'>;
  primaryVenue?: Pick<Venue, 'id' | 'code' | 'name' | 'colorHex'> | null;
  agreement?: CollectiveAgreement | null;
  variations?: EmploymentVariation[];
}

export interface TimeEntry {
  id: string;
  employeeId: string;
  venueId?: string | null;
  serverTimestamp: string;
  workDate: string;
  entryType: TimeEntryType;
  method: TimeEntryMethod;
  ipAddress?: string | null;
  userAgent?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  notes?: string | null;
  integrityHash: string;
  prevEntryHash?: string | null;
  createdAt: string;
  employee?: Pick<EmployeeSummary, 'id' | 'employeeCode' | 'jobTitle' | 'user'>;
  venue?: Pick<Venue, 'id' | 'code' | 'name' | 'colorHex'> | null;
}

export interface TimeEntryRectification {
  id: string;
  originalEntryId: string;
  employeeId: string;
  requestedTimestamp: string;
  requestedEntryType: TimeEntryType;
  reason: string;
  status: RectificationStatus;
  requestedByUserId: string;
  reviewedByUserId?: string | null;
  reviewedAt?: string | null;
  reviewNotes?: string | null;
  integrityHash: string;
  createdAt: string;
  originalEntry?: TimeEntry;
  employee?: Pick<EmployeeSummary, 'id' | 'employeeCode' | 'user'>;
}

export interface TodayClockStatus {
  employee: EmployeeSummary;
  workDate: string;
  state: WorkDayState;
  workedMinutes: number;
  entries: TimeEntry[];
  allowedNextTypes: TimeEntryType[];
}

export interface LeaveRequest {
  id: string;
  employeeId: string;
  type: LeaveType;
  status: LeaveStatus;
  startDate: string;
  endDate: string;
  totalDays: number;
  reason?: string | null;
  justificationFileUrl?: string | null;
  agreementValidationSnapshot: {
    valid?: boolean;
    maxAllowedDays?: number;
    usedDaysBefore?: number;
    remainingDaysAfter?: number;
    warnings?: string[];
  };
  reviewedByUserId?: string | null;
  reviewedAt?: string | null;
  reviewNotes?: string | null;
  createdAt: string;
  employee?: Pick<EmployeeSummary, 'id' | 'employeeCode' | 'jobTitle' | 'user'>;
}

export interface LeaveBalanceItem {
  type: LeaveType;
  label: string;
  maxAllowedDays: number;
  usedDays: number;
  pendingDays: number;
  remainingDays: number;
}

export interface HRDocument {
  id: string;
  employeeId: string;
  title: string;
  category: string;
  fileUrl?: string | null;
  issuedAt?: string | null;
  expiresAt?: string | null;
  status: DocumentStatus;
  signatureDataUrl?: string | null;
  signedAt?: string | null;
  isMandatory: boolean;
  verifiedByUserId?: string | null;
  verifiedAt?: string | null;
  notes?: string | null;
  createdAt: string;
  employee?: Pick<EmployeeSummary, 'id' | 'employeeCode' | 'user'>;
}

export interface HRAlert {
  id: string;
  employeeId?: string | null;
  type: HRAlertType;
  severity: HRAlertSeverity;
  title: string;
  description: string;
  dueDate?: string | null;
  isResolved: boolean;
  resolvedAt?: string | null;
  createdAt: string;
  employee?: Pick<EmployeeSummary, 'id' | 'employeeCode' | 'user'> | null;
}

export interface ItssAuditLogItem {
  id: string;
  actorUserId?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  beforeData?: unknown;
  afterData?: unknown;
  ipAddress?: string | null;
  createdAt: string;
}

export interface ItssInspectionRecords {
  employees: EmployeeSummary[];
  timeEntries: TimeEntry[];
  rectifications: TimeEntryRectification[];
  auditLogs: ItssAuditLogItem[];
  chainVerification: {
    valid: boolean;
    totalChecked: number;
    brokenIds: string[];
  };
  totals: {
    totalEntries: number;
    totalWorkedHours: number;
    pendingRectifications: number;
  };
}

// ============================================================================
// FASE 5: FACTURACIÓN VERI*FACTU, PAGOS, SEPA, GASTOS Y ANALÍTICA EJECUTIVA
// ============================================================================

export type InvoiceType = 'ORDINARIA' | 'SIMPLIFICADA' | 'RECTIFICATIVA' | 'PRESUPUESTO';

export type InvoiceStatus =
  | 'DRAFT'
  | 'ISSUED'
  | 'RECTIFIED'
  | 'CANCELLED'
  | 'ACCEPTED_QUOTE';

export type PaymentMethod =
  | 'CASH'
  | 'CARD'
  | 'BANK_TRANSFER'
  | 'SEPA_DIRECT_DEBIT'
  | 'BIZUM'
  | 'OTHER';

export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED' | 'PARTIAL';

export type ExpenseCategory =
  | 'ALQUILER_INSTALACION'
  | 'SUMINISTROS'
  | 'NOMINAS_SS'
  | 'MATERIAL_DEPORTIVO'
  | 'MANTENIMIENTO'
  | 'MARKETING'
  | 'ASESORIA_LEGAL'
  | 'SEGUROS'
  | 'OTROS';

export interface InvoiceSeries {
  id: string;
  code: string;
  name: string;
  invoiceType: InvoiceType;
  fiscalYear: number;
  prefix: string;
  nextSequence: number;
  isActive: boolean;
}

export interface InvoiceLine {
  id: string;
  invoiceId: string;
  lineOrder: number;
  serviceId?: string | null;
  description: string;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  taxRate: number;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  service?: Pick<Service, 'id' | 'code' | 'name'> | null;
}

export interface Invoice {
  id: string;
  seriesId: string;
  sequenceNumber: number;
  invoiceNumber: string;
  invoiceType: InvoiceType;
  status: InvoiceStatus;
  clientId?: string | null;
  venueId?: string | null;
  issueDate: string;
  dueDate?: string | null;
  issuerName: string;
  issuerNif: string;
  issuerAddress: string;
  recipientName: string;
  recipientNif?: string | null;
  recipientAddress?: string | null;
  subtotal: number;
  taxTotal: number;
  totalAmount: number;
  currency: string;
  notes?: string | null;
  rectifiedInvoiceId?: string | null;
  sourceQuoteId?: string | null;
  verifactuPrevHash?: string | null;
  verifactuHash: string;
  verifactuTimestamp: string;
  verifactuQrPayload: string;
  verifactuStatus: string;
  verifactuAeatCsv?: string | null;
  series?: Pick<InvoiceSeries, 'id' | 'code' | 'name' | 'invoiceType' | 'prefix'>;
  client?: Pick<ClientProfile, 'id' | 'firstName' | 'lastName' | 'dniNie' | 'institutionName' | 'institutionCif'> | null;
  venue?: Pick<Venue, 'id' | 'code' | 'name' | 'colorHex'> | null;
  lines?: InvoiceLine[];
}

export interface FiscalEventLog {
  id: string;
  invoiceId?: string | null;
  eventType: string;
  eventPayload: Record<string, unknown>;
  prevEventHash?: string | null;
  eventHash: string;
  actorUserId?: string | null;
  createdAt: string;
  invoice?: Pick<Invoice, 'id' | 'invoiceNumber' | 'invoiceType'> | null;
}

export interface Payment {
  id: string;
  invoiceId?: string | null;
  clientId: string;
  membershipId?: string | null;
  sepaRemittanceId?: string | null;
  amount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  reference?: string | null;
  paidAt?: string | null;
  notes?: string | null;
  createdAt: string;
  invoice?: Pick<Invoice, 'id' | 'invoiceNumber' | 'dueDate' | 'totalAmount'> | null;
  client?: Pick<ClientProfile, 'id' | 'firstName' | 'lastName' | 'email' | 'phone' | 'iban' | 'sepaMandateRef'>;
}

export interface SepaRemittance {
  id: string;
  remittanceCode: string;
  creditorName: string;
  creditorIban: string;
  executionDate: string;
  totalAmount: number;
  totalTransactions: number;
  status: string;
  xmlPayloadUrl?: string | null;
  xmlContent?: string | null;
  createdAt: string;
  payments?: Payment[];
}

export interface Supplier {
  id: string;
  name: string;
  nif: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  iban?: string | null;
  defaultCategory?: ExpenseCategory | null;
  isActive: boolean;
}

export interface Expense {
  id: string;
  venueId?: string | null;
  serviceId?: string | null;
  supplierId?: string | null;
  category: ExpenseCategory;
  invoiceReference?: string | null;
  description: string;
  expenseDate: string;
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  irpfRate: number;
  irpfAmount: number;
  totalAmount: number;
  isPaid: boolean;
  paidAt?: string | null;
  receiptUrl?: string | null;
  venue?: Pick<Venue, 'id' | 'code' | 'name' | 'colorHex'> | null;
  service?: Pick<Service, 'id' | 'code' | 'name'> | null;
  supplier?: Pick<Supplier, 'id' | 'name' | 'nif'> | null;
}

export interface QuarterlyTaxRow {
  quarter: 'T1' | 'T2' | 'T3' | 'T4';
  invoicedSubtotal: number;
  outputVat: number;
  deductibleExpensesSubtotal: number;
  inputVat: number;
  netVatResult: number;
  irpfWithheld: number;
}

export interface VenueProfitabilityRow {
  venueId: string;
  venueCode: string;
  venueName: string;
  colorHex: string;
  revenue: number;
  expenses: number;
  netMargin: number;
  marginPercent: number;
}

export interface ExecutiveAnalytics {
  year: number;
  kpis: {
    totalRevenue: number;
    totalExpenses: number;
    netMargin: number;
    pendingOverdueAmount: number;
    overdueCount: number;
    activeClients: number;
    retentionRatePercent: number;
    averageOccupancyPercent: number;
    staffWorkedHours: number;
  };
  venueProfitability: VenueProfitabilityRow[];
  quarterlyTaxes: QuarterlyTaxRow[];
}

// ============================================================================
// FASE 6: PILOTO AUTOMÁTICO Y CENTRO DE NOTIFICACIONES DEMO
// ============================================================================

export type AutomationCategory = 'OPERACIONES' | 'RETENCION' | 'TESORERIA' | 'CAPTACION' | 'RRHH';

export interface AutomationRule {
  id: string;
  code: string;
  name: string;
  description: string;
  category: AutomationCategory | string;
  trigger: NotificationTrigger;
  channels: NotificationChannel[];
  isEnabled: boolean;
  scheduleLabel: string;
  configJson: Record<string, number | string | boolean>;
  subjectTemplate?: string | null;
  bodyTemplate: string;
  lastRunAt?: string | null;
  lastRunCount: number;
  totalSentCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface AutomationRunResult {
  mode: 'DEMO_SANDBOX' | string;
  executedRules: number | Array<{ code: string; name: string; generatedCount: number }>;
  totalGenerated: number;
  byChannel: Record<string, number>;
  logs: NotificationLog[];
}

export interface NotificationIntegrationStatus {
  id?: string;
  key?: string;
  name: string;
  channel?: string;
  status: 'DEMO_SANDBOX' | 'CONNECTED' | 'READY' | string;
  provider?: string;
  description?: string;
  envVars?: string[];
  requiredEnv?: string[];
}

export interface NotificationSummary {
  mode: 'DEMO_SANDBOX' | string;
  activeRules: number;
  totalRules: number;
  sentToday: number;
  totalLogs: number;
  byChannel: {
    EMAIL: number;
    WHATSAPP: number;
    SMS: number;
    IN_APP: number;
  };
  lastRunAt?: string | null;
  integrations: NotificationIntegrationStatus[];
}

export interface DemoTestNotificationPayload {
  channel: 'EMAIL' | 'WHATSAPP' | 'BOTH';
  clientId?: string;
  recipientName?: string;
  recipientEmail?: string;
  recipientPhone?: string;
  trigger?: NotificationTrigger;
  subject?: string;
  body: string;
}


