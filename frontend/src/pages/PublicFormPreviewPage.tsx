import * as React from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Baby,
  Building2,
  CheckCircle2,
  Clock,
  Dumbbell,
  HeartPulse,
  MessageCircle,
  Send,
  Users,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { apiClient, buildWhatsAppLink } from '@/lib/api';
import { cn, formatCurrency } from '@/lib/utils';
import type { DemandSubmission, FormFieldDefinition, PublicFormResponse } from '@/types/erp';

export function PublicFormPreviewPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const [formMeta, setFormMeta] = React.useState<PublicFormResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [submitted, setSubmitted] = React.useState<DemandSubmission | null>(null);

  // Applicant fields
  const [firstName, setFirstName] = React.useState('');
  const [lastName, setLastName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [dni, setDni] = React.useState('');

  // Guardian fields
  const [guardianName, setGuardianName] = React.useState('');
  const [guardianDni, setGuardianDni] = React.useState('');
  const [guardianPhone, setGuardianPhone] = React.useState('');
  const [guardianEmail, setGuardianEmail] = React.useState('');

  // Institution fields
  const [institutionName, setInstitutionName] = React.useState('');
  const [institutionCif, setInstitutionCif] = React.useState('');

  // Medical RGPD fields
  const [medicalNotes, setMedicalNotes] = React.useState('');
  const [medicalConsent, setMedicalConsent] = React.useState(false);

  // Dynamic answers
  const [answers, setAnswers] = React.useState<Record<string, string | number | boolean>>({});

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    setSubmitted(null);
    setError(null);
    apiClient
      .getPublicFormBySlug(slug)
      .then((res) => {
        if (!active) return;
        setFormMeta(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const service = formMeta?.service;
  const venue = formMeta?.venue;
  const template = formMeta?.formTemplate;
  const fields: FormFieldDefinition[] = template?.schemaJson?.fields || [];

  const needsGuardian = Boolean(
    service?.requiresLegalGuardian || template?.schemaJson?.requiresLegalGuardian,
  );
  const needsMedical = Boolean(
    service?.requiresMedicalInfo || template?.schemaJson?.requiresMedicalInfo,
  );
  const needsInstitution = Boolean(
    venue?.type === 'INSTITUTIONAL_EXTERNAL' || template?.schemaJson?.requiresInstitutionData,
  );

  const handleFieldChange = (name: string, value: string | number | boolean) => {
    setAnswers((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!service) return;
    setError(null);

    if (needsGuardian && (!guardianName.trim() || !guardianDni.trim())) {
      setError('Para menores de edad es obligatorio indicar nombre y DNI del tutor legal.');
      return;
    }

    if (needsMedical && !medicalConsent) {
      setError('Debes aceptar el consentimiento explícito RGPD Art. 9 para datos de salud.');
      return;
    }

    if (needsInstitution && (!institutionName.trim() || !institutionCif.trim())) {
      setError('Indica el nombre de la entidad y su CIF para servicios institucionales.');
      return;
    }

    for (const field of fields) {
      if (!field.required) continue;
      const val = answers[field.name];
      if (field.type === 'checkbox') {
        if (val !== true) {
          setError(`Debes marcar el campo obligatorio: ${field.label}`);
          return;
        }
      } else if (val === undefined || val === null || String(val).trim() === '') {
        setError(`Completa el campo obligatorio: ${field.label}`);
        return;
      }
    }

    setSubmitting(true);
    try {
      const mergedAnswers = {
        ...answers,
        ...(needsMedical && medicalNotes.trim() ? { medicalConditions: medicalNotes.trim() } : {}),
      };

      const res = await apiClient.submitPublicForm(slug, {
        applicantFirstName: firstName.trim(),
        applicantLastName: lastName.trim(),
        applicantEmail: email.trim(),
        applicantPhone: phone.trim() || undefined,
        applicantDni: dni.trim() || undefined,
        isMinor: needsGuardian,
        guardianName: needsGuardian ? guardianName.trim() : undefined,
        guardianDni: needsGuardian ? guardianDni.trim() : undefined,
        guardianPhone: needsGuardian ? guardianPhone.trim() || undefined : undefined,
        guardianEmail: needsGuardian ? guardianEmail.trim() || undefined : undefined,
        institutionName: needsInstitution ? institutionName.trim() : undefined,
        institutionCif: needsInstitution ? institutionCif.trim().toUpperCase() : undefined,
        hasMedicalNotes: needsMedical,
        answersJson: mergedAnswers,
      });
      setSubmitted(res.submission);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar la solicitud.');
    } finally {
      setSubmitting(false);
    }
  };

  const renderField = (field: FormFieldDefinition) => {
    const val = answers[field.name];
    const normalizedOptions = (field.options || []).map((opt) =>
      typeof opt === 'string' ? { label: opt, value: opt } : opt,
    );

    if (field.type === 'checkbox') {
      return (
        <label
          key={field.name}
          className="flex cursor-pointer items-start gap-2.5 rounded-xl border bg-muted/30 p-3 text-sm"
        >
          <input
            type="checkbox"
            checked={val === true}
            onChange={(e) => handleFieldChange(field.name, e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-input accent-orange-500"
          />
          <span>
            {field.label}
            {field.required && <span className="ml-1 text-red-600">*</span>}
          </span>
        </label>
      );
    }

    return (
      <div key={field.name} className="space-y-1.5">
        <Label htmlFor={`dyn-${field.name}`}>
          {field.label}
          {field.required && <span className="ml-1 text-red-600">*</span>}
          {(field.rgpdProtected || field.isGdprMedical) && (
            <Badge variant="warning" className="ml-2 text-[10px]">
              RGPD Art. 9
            </Badge>
          )}
        </Label>

        {field.type === 'select' ? (
          <Select
            id={`dyn-${field.name}`}
            required={field.required}
            value={typeof val === 'string' ? val : ''}
            onChange={(e) => handleFieldChange(field.name, e.target.value)}
          >
            <option value="">Selecciona una opción...</option>
            {normalizedOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        ) : field.type === 'radio' ? (
          <div className="flex flex-wrap gap-3 pt-1">
            {normalizedOptions.map((opt) => (
              <label key={opt.value} className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="radio"
                  name={`dyn-${field.name}`}
                  value={opt.value}
                  checked={val === opt.value}
                  onChange={() => handleFieldChange(field.name, opt.value)}
                  className="accent-orange-500"
                />
                {opt.label}
              </label>
            ))}
          </div>
        ) : field.type === 'textarea' ? (
          <textarea
            id={`dyn-${field.name}`}
            required={field.required}
            rows={3}
            value={typeof val === 'string' ? val : ''}
            onChange={(e) => handleFieldChange(field.name, e.target.value)}
            placeholder={field.placeholder || ''}
            className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        ) : (
          <Input
            id={`dyn-${field.name}`}
            type={field.type === 'phone' ? 'tel' : field.type}
            required={field.required}
            value={val !== undefined && val !== null ? String(val) : ''}
            onChange={(e) =>
              handleFieldChange(
                field.name,
                field.type === 'number' ? Number(e.target.value) : e.target.value,
              )
            }
            placeholder={field.placeholder || ''}
          />
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-background px-4 py-8">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500 text-white shadow-sm">
              <Dumbbell className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-foreground">ENTRENAR-T</p>
              <p className="text-[11px] text-muted-foreground">Inscripción y Solicitud Online</p>
            </div>
          </div>

          <Link
            to="/sedes-servicios"
            className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'gap-1.5')}
          >
            <ArrowLeft className="h-4 w-4" />
            Volver al ERP
          </Link>
        </div>

        {loading ? (
          <Card className="h-72 animate-pulse bg-muted/40" />
        ) : !service || !venue ? (
          <Card>
            <CardHeader>
              <CardTitle>Formulario público no encontrado</CardTitle>
              <CardDescription>
                No existe un servicio activo asociado a <code>/f/{slug}</code>.
              </CardDescription>
            </CardHeader>
          </Card>
        ) : submitted ? (
          <Card className="overflow-hidden border-emerald-200 shadow-lg">
            <div className="h-2 w-full bg-emerald-500" />
            <CardHeader>
              <div className="flex items-center gap-2 text-emerald-700">
                <CheckCircle2 className="h-6 w-6" />
                <CardTitle>¡Solicitud registrada correctamente!</CardTitle>
              </div>
              <CardDescription>
                Hemos recibido tu inscripción para <strong>{service.name}</strong> en{' '}
                <strong>{venue.name}</strong>.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-xl border bg-muted/40 p-4 text-sm space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Referencia:</span>
                  <code className="rounded bg-white px-2 py-0.5 font-mono text-xs font-semibold">
                    {submitted.id}
                  </code>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Estado inicial:</span>
                  <Badge variant="outline">{submitted.status}</Badge>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Solicitante:</span>
                  <span className="font-medium">
                    {submitted.applicantFirstName} {submitted.applicantLastName}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <a
                  href={buildWhatsAppLink(
                    '34600100002',
                    `Hola ENTRENAR-T, acabo de enviar mi solicitud (${submitted.id}) para ${service.name} (${venue.name}). ¡Gracias!`,
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(
                    buttonVariants({ variant: 'default' }),
                    'gap-2 bg-emerald-600 hover:bg-emerald-700',
                  )}
                >
                  <MessageCircle className="h-4 w-4" />
                  Confirmar / Consultar por WhatsApp
                </a>

                <Button variant="outline" onClick={() => setSubmitted(null)}>
                  Enviar otra solicitud
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className="overflow-hidden shadow-lg">
            <div className="h-2 w-full" style={{ backgroundColor: venue.colorHex }} />
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold"
                  style={{
                    borderColor: `${venue.colorHex}55`,
                    backgroundColor: `${venue.colorHex}14`,
                  }}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: venue.colorHex }}
                  />
                  {venue.name}
                </span>
                <Badge variant="outline">{service.code}</Badge>
              </div>
              <CardTitle className="pt-2 text-xl">{service.name}</CardTitle>
              <CardDescription>{template?.description || service.description}</CardDescription>
            </CardHeader>

            <CardContent className="space-y-6">
              <div className="grid grid-cols-3 gap-3 rounded-xl bg-muted/50 p-3 text-xs">
                <div>
                  <span className="flex items-center gap-1 text-muted-foreground">
                    <Users className="h-3.5 w-3.5" /> Aforo
                  </span>
                  <p className="mt-0.5 font-semibold">{service.defaultCapacity} plazas</p>
                </div>
                <div>
                  <span className="flex items-center gap-1 text-muted-foreground">
                    <Clock className="h-3.5 w-3.5" /> Duración
                  </span>
                  <p className="mt-0.5 font-semibold">{service.durationMinutes} min</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Tarifa base</span>
                  <p className="mt-0.5 font-semibold">
                    {formatCurrency(service.basePrice)} + {Number(service.taxRate)}% IVA
                  </p>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Datos del solicitante / alumno */}
                <div className="space-y-3">
                  <h2 className="text-sm font-semibold text-foreground">
                    Datos del participante / solicitante
                  </h2>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="pub-fn">Nombre *</Label>
                      <Input
                        id="pub-fn"
                        required
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="pub-ln">Apellidos *</Label>
                      <Input
                        id="pub-ln"
                        required
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="pub-email">Correo electrónico *</Label>
                      <Input
                        id="pub-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="pub-phone">Teléfono / WhatsApp</Label>
                      <Input
                        id="pub-phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+34 600 000 000"
                      />
                    </div>
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="pub-dni">DNI / NIE (opcional si es menor)</Label>
                      <Input
                        id="pub-dni"
                        value={dni}
                        onChange={(e) => setDni(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                {/* Bloque Tutor Legal */}
                {needsGuardian && (
                  <div className="space-y-3 rounded-xl border border-sky-200 bg-sky-50/60 p-4">
                    <div className="flex items-center gap-2 text-sm font-semibold text-sky-900">
                      <Baby className="h-4 w-4" />
                      Datos del Padre / Madre / Tutor Legal (Menor)
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="pub-gname">Nombre completo del tutor *</Label>
                        <Input
                          id="pub-gname"
                          required
                          value={guardianName}
                          onChange={(e) => setGuardianName(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="pub-gdni">DNI / NIE del tutor *</Label>
                        <Input
                          id="pub-gdni"
                          required
                          value={guardianDni}
                          onChange={(e) => setGuardianDni(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="pub-gphone">Teléfono del tutor</Label>
                        <Input
                          id="pub-gphone"
                          type="tel"
                          value={guardianPhone}
                          onChange={(e) => setGuardianPhone(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="pub-gemail">Email del tutor</Label>
                        <Input
                          id="pub-gemail"
                          type="email"
                          value={guardianEmail}
                          onChange={(e) => setGuardianEmail(e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Bloque Entidad / CIF */}
                {needsInstitution && (
                  <div className="space-y-3 rounded-xl border border-violet-200 bg-violet-50/60 p-4">
                    <div className="flex items-center gap-2 text-sm font-semibold text-violet-900">
                      <Building2 className="h-4 w-4" />
                      Datos de la Entidad / Institución
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="pub-inst">Nombre de la entidad *</Label>
                        <Input
                          id="pub-inst"
                          required
                          value={institutionName}
                          onChange={(e) => setInstitutionName(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="pub-cif">CIF de la entidad *</Label>
                        <Input
                          id="pub-cif"
                          required
                          value={institutionCif}
                          onChange={(e) => setInstitutionCif(e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Campos dinámicos del FormTemplate */}
                {fields.length > 0 && (
                  <div className="space-y-3">
                    <h2 className="text-sm font-semibold text-foreground">
                      Información específica de la actividad
                    </h2>
                    <div className="space-y-3">{fields.map(renderField)}</div>
                  </div>
                )}

                {/* Bloque RGPD Art. 9 */}
                {needsMedical && (
                  <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4">
                    <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
                      <HeartPulse className="h-4 w-4" />
                      Información Médica Protegida (RGPD Art. 9)
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="pub-med">
                        Observaciones médicas o necesidades de adaptación
                      </Label>
                      <textarea
                        id="pub-med"
                        rows={3}
                        value={medicalNotes}
                        onChange={(e) => setMedicalNotes(e.target.value)}
                        placeholder="Alergias, adaptaciones acuáticas, informe de referencia..."
                        className="w-full rounded-lg border border-input bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                    </div>
                    <label className="flex cursor-pointer items-start gap-2 text-xs text-amber-950">
                      <input
                        type="checkbox"
                        checked={medicalConsent}
                        onChange={(e) => setMedicalConsent(e.target.checked)}
                        className="mt-0.5 h-4 w-4 accent-orange-500"
                      />
                      <span>
                        Consiento expresamente el tratamiento confidencial de datos de salud
                        conforme al Art. 9 del RGPD exclusivamente para garantizar la seguridad de
                        la actividad deportiva. *
                      </span>
                    </label>
                  </div>
                )}

                {error && (
                  <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    <span>{error}</span>
                  </div>
                )}

                <Button type="submit" size="lg" className="w-full gap-2" disabled={submitting}>
                  <Send className="h-4 w-4" />
                  {submitting ? 'Enviando solicitud...' : 'Enviar solicitud de inscripción'}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
