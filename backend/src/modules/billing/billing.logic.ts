export interface InvoiceLineInput {
  serviceId?: string | null;
  description: string;
  quantity: number;
  unitPrice: number;
  discountPercent?: number;
  taxRate?: number;
}

export interface ComputedInvoiceLine extends InvoiceLineInput {
  lineOrder: number;
  discountPercent: number;
  taxRate: number;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateInvoiceLinesAndTotals(lines: InvoiceLineInput[]): {
  lines: ComputedInvoiceLine[];
  subtotal: number;
  taxTotal: number;
  totalAmount: number;
} {
  const computedLines: ComputedInvoiceLine[] = lines.map((line, index) => {
    const qty = Number(line.quantity);
    const price = Number(line.unitPrice);
    const discountPercent = Number(line.discountPercent ?? 0);
    const taxRate = Number(line.taxRate ?? 21);

    const gross = qty * price;
    const discount = gross * (discountPercent / 100);
    const subtotal = roundMoney(gross - discount);
    const taxAmount = roundMoney(subtotal * (taxRate / 100));
    const totalAmount = roundMoney(subtotal + taxAmount);

    return {
      serviceId: line.serviceId ?? null,
      description: line.description,
      quantity: qty,
      unitPrice: price,
      lineOrder: index + 1,
      discountPercent,
      taxRate,
      subtotal,
      taxAmount,
      totalAmount,
    };
  });

  const subtotal = roundMoney(computedLines.reduce((acc, l) => acc + l.subtotal, 0));
  const taxTotal = roundMoney(computedLines.reduce((acc, l) => acc + l.taxAmount, 0));
  const totalAmount = roundMoney(computedLines.reduce((acc, l) => acc + l.totalAmount, 0));

  return { lines: computedLines, subtotal, taxTotal, totalAmount };
}

function escapeXml(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export interface VerifactuXmlInput {
  invoiceNumber: string;
  invoiceType: string;
  issueDate: Date | string;
  issuerName: string;
  issuerNif: string;
  recipientName: string;
  recipientNif?: string | null;
  subtotal: number | string;
  taxTotal: number | string;
  totalAmount: number | string;
  verifactuPrevHash?: string | null;
  verifactuHash: string;
  verifactuTimestamp: Date | string;
  verifactuQrPayload: string;
}

/**
 * Genera el XML RegistroAlta conforme al Reglamento VERI*FACTU (RD 1007/2023).
 */
export function buildVerifactuAeatXml(invoice: VerifactuXmlInput): string {
  const issueIso =
    invoice.issueDate instanceof Date
      ? invoice.issueDate.toISOString().slice(0, 10)
      : invoice.issueDate.slice(0, 10);
  const tsIso =
    invoice.verifactuTimestamp instanceof Date
      ? invoice.verifactuTimestamp.toISOString()
      : invoice.verifactuTimestamp;

  const prevBlock = invoice.verifactuPrevHash
    ? `<RegistroAnterior><Huella>${escapeXml(invoice.verifactuPrevHash)}</Huella></RegistroAnterior>`
    : '<PrimerRegistro>S</PrimerRegistro>';

  const recipientBlock = invoice.recipientNif
    ? `<Destinatarios><IDDestinatario><NombreRazon>${escapeXml(invoice.recipientName)}</NombreRazon><NIF>${escapeXml(invoice.recipientNif)}</NIF></IDDestinatario></Destinatarios>`
    : '';

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<SuministroLRFacturasEmitidas xmlns="https://www2.agenciatributaria.gob.es/static_files/common/internet/dep/aplicaciones/es/aeat/tike/cont/ws/SuministroLR.xsd">',
    '  <RegistroFactura>',
    '    <RegistroAlta>',
    '      <IDVersion>1.0</IDVersion>',
    '      <IDFactura>',
    `        <IDEmisorFactura>${escapeXml(invoice.issuerNif.toUpperCase())}</IDEmisorFactura>`,
    `        <NumSerieFactura>${escapeXml(invoice.invoiceNumber)}</NumSerieFactura>`,
    `        <FechaExpedicionFactura>${escapeXml(issueIso)}</FechaExpedicionFactura>`,
    '      </IDFactura>',
    `      <NombreRazonEmisor>${escapeXml(invoice.issuerName)}</NombreRazonEmisor>`,
    `      <TipoFactura>${escapeXml(invoice.invoiceType)}</TipoFactura>`,
    recipientBlock ? `      ${recipientBlock}` : '',
    `      <BaseImponibleOimporteNoSujeto>${Number(invoice.subtotal).toFixed(2)}</BaseImponibleOimporteNoSujeto>`,
    `      <CuotaTotal>${Number(invoice.taxTotal).toFixed(2)}</CuotaTotal>`,
    `      <ImporteTotal>${Number(invoice.totalAmount).toFixed(2)}</ImporteTotal>`,
    `      <Encadenamiento>${prevBlock}</Encadenamiento>`,
    '      <SistemaInformatico>',
    '        <NombreRazon>ENTRENAR-T ERP</NombreRazon>',
    `        <IdSistemaInformatico>ET01</IdSistemaInformatico>`,
    '        <Version>1.0.0</Version>',
    '      </SistemaInformatico>',
    `      <FechaHoraHusoGenRegistro>${escapeXml(tsIso)}</FechaHoraHusoGenRegistro>`,
    '      <TipoHuella>01</TipoHuella>',
    `      <Huella>${escapeXml(invoice.verifactuHash)}</Huella>`,
    `      <UrlCotejoQR>${escapeXml(invoice.verifactuQrPayload)}</UrlCotejoQR>`,
    '    </RegistroAlta>',
    '  </RegistroFactura>',
    '</SuministroLRFacturasEmitidas>',
  ]
    .filter(Boolean)
    .join('\n');
}

export interface SepaTransactionInput {
  endToEndId: string;
  amount: number;
  mandateId: string;
  mandateSignedDate: string; // YYYY-MM-DD
  debtorName: string;
  debtorIban: string;
  concept: string;
}

export interface SepaRemittanceXmlInput {
  remittanceCode: string;
  creditorName: string;
  creditorIban: string;
  creditorSchemeId?: string;
  executionDate: string; // YYYY-MM-DD
  createdAtIso?: string;
  transactions: SepaTransactionInput[];
}

/**
 * Genera el fichero XML SEPA Direct Debit ISO 20022 (pain.008.001.02).
 */
export function buildSepaPain008Xml(input: SepaRemittanceXmlInput): string {
  const nbOfTxs = input.transactions.length;
  const ctrlSum = roundMoney(input.transactions.reduce((acc, t) => acc + t.amount, 0)).toFixed(2);
  const creationTs = input.createdAtIso ?? new Date().toISOString();
  const schemeId = input.creditorSchemeId ?? 'ES98000B12345678';

  const txBlocks = input.transactions
    .map(
      (tx) => `      <DrctDbtTxInf>
        <PmtId>
          <EndToEndId>${escapeXml(tx.endToEndId)}</EndToEndId>
        </PmtId>
        <InstdAmt Ccy="EUR">${tx.amount.toFixed(2)}</InstdAmt>
        <DrctDbtTx>
          <MndtRltdInf>
            <MndtId>${escapeXml(tx.mandateId)}</MndtId>
            <DtOfSgntr>${escapeXml(tx.mandateSignedDate.slice(0, 10))}</DtOfSgntr>
          </MndtRltdInf>
        </DrctDbtTx>
        <Dbtr>
          <Nm>${escapeXml(tx.debtorName)}</Nm>
        </Dbtr>
        <DbtrAcct>
          <Id>
            <IBAN>${escapeXml(tx.debtorIban.replace(/\s+/g, '').toUpperCase())}</IBAN>
          </Id>
        </DbtrAcct>
        <RmtInf>
          <Ustrd>${escapeXml(tx.concept)}</Ustrd>
        </RmtInf>
      </DrctDbtTxInf>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pain.008.001.02" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <CstmrDrctDbtInitn>
    <GrpHdr>
      <MsgId>${escapeXml(input.remittanceCode)}</MsgId>
      <CreDtTm>${escapeXml(creationTs)}</CreDtTm>
      <NbOfTxs>${nbOfTxs}</NbOfTxs>
      <CtrlSum>${ctrlSum}</CtrlSum>
      <InitgPty>
        <Nm>${escapeXml(input.creditorName)}</Nm>
      </InitgPty>
    </GrpHdr>
    <PmtInf>
      <PmtInfId>${escapeXml(`${input.remittanceCode}-PMT1`)}</PmtInfId>
      <PmtMtd>DD</PmtMtd>
      <NbOfTxs>${nbOfTxs}</NbOfTxs>
      <CtrlSum>${ctrlSum}</CtrlSum>
      <PmtTpInf>
        <SvcLvl><Cd>SEPA</Cd></SvcLvl>
        <LclInstrm><Cd>CORE</Cd></LclInstrm>
        <SeqTp>RCUR</SeqTp>
      </PmtTpInf>
      <ReqdColltnDt>${escapeXml(input.executionDate.slice(0, 10))}</ReqdColltnDt>
      <Cdtr>
        <Nm>${escapeXml(input.creditorName)}</Nm>
      </Cdtr>
      <CdtrAcct>
        <Id>
          <IBAN>${escapeXml(input.creditorIban.replace(/\s+/g, '').toUpperCase())}</IBAN>
        </Id>
      </CdtrAcct>
      <CdtrSchmeId>
        <Id>
          <PrvtId>
            <Othr>
              <Id>${escapeXml(schemeId)}</Id>
              <SchmeNm><Prtry>SEPA</Prtry></SchmeNm>
            </Othr>
          </PrvtId>
        </Id>
      </CdtrSchmeId>
${txBlocks}
    </PmtInf>
  </CstmrDrctDbtInitn>
</Document>`;
}

export interface QuarterlyTaxRow {
  quarter: 1 | 2 | 3 | 4;
  label: string;
  year: number;
  salesSubtotal: number;
  vatOutput: number;
  expensesSubtotal: number;
  vatInput: number;
  vatNetResult: number;
  irpfWithheld: number;
}

export function computeQuarterlyTaxSummary(
  invoices: Array<{
    invoiceType: string;
    status: string;
    issueDate: Date | string;
    subtotal: number | string;
    taxTotal: number | string;
  }>,
  expenses: Array<{
    expenseDate: Date | string;
    subtotal: number | string;
    taxAmount: number | string;
    irpfAmount?: number | string;
  }>,
  year: number,
): QuarterlyTaxRow[] {
  const quarters: QuarterlyTaxRow[] = ([1, 2, 3, 4] as const).map((q) => ({
    quarter: q,
    label: `T${q}`,
    year,
    salesSubtotal: 0,
    vatOutput: 0,
    expensesSubtotal: 0,
    vatInput: 0,
    vatNetResult: 0,
    irpfWithheld: 0,
  }));

  for (const inv of invoices) {
    if (inv.invoiceType === 'PRESUPUESTO' || inv.status === 'CANCELLED') continue;
    const d = new Date(inv.issueDate);
    if (Number.isNaN(d.getTime()) || d.getUTCFullYear() !== year) continue;
    const qIndex = Math.floor(d.getUTCMonth() / 3);
    const row = quarters[qIndex];
    if (!row) continue;
    row.salesSubtotal = roundMoney(row.salesSubtotal + Number(inv.subtotal));
    row.vatOutput = roundMoney(row.vatOutput + Number(inv.taxTotal));
  }

  for (const exp of expenses) {
    const d = new Date(exp.expenseDate);
    if (Number.isNaN(d.getTime()) || d.getUTCFullYear() !== year) continue;
    const qIndex = Math.floor(d.getUTCMonth() / 3);
    const row = quarters[qIndex];
    if (!row) continue;
    row.expensesSubtotal = roundMoney(row.expensesSubtotal + Number(exp.subtotal));
    row.vatInput = roundMoney(row.vatInput + Number(exp.taxAmount));
    row.irpfWithheld = roundMoney(row.irpfWithheld + Number(exp.irpfAmount ?? 0));
  }

  for (const row of quarters) {
    row.vatNetResult = roundMoney(row.vatOutput - row.vatInput);
  }

  return quarters;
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

export function computeVenueProfitability(
  venues: Array<{ id: string; code: string; name: string; colorHex: string }>,
  invoices: Array<{
    venueId: string | null;
    invoiceType: string;
    status: string;
    totalAmount: number | string;
  }>,
  expenses: Array<{
    venueId: string | null;
    totalAmount: number | string;
  }>,
): VenueProfitabilityRow[] {
  return venues.map((venue) => {
    const revenue = roundMoney(
      invoices
        .filter(
          (i) =>
            i.venueId === venue.id &&
            i.invoiceType !== 'PRESUPUESTO' &&
            i.status !== 'CANCELLED',
        )
        .reduce((acc, i) => acc + Number(i.totalAmount), 0),
    );

    const venueExpenses = roundMoney(
      expenses
        .filter((e) => e.venueId === venue.id)
        .reduce((acc, e) => acc + Number(e.totalAmount), 0),
    );

    const netMargin = roundMoney(revenue - venueExpenses);
    const marginPercent = revenue > 0 ? roundMoney((netMargin / revenue) * 100) : 0;

    return {
      venueId: venue.id,
      venueCode: venue.code,
      venueName: venue.name,
      colorHex: venue.colorHex,
      revenue,
      expenses: venueExpenses,
      netMargin,
      marginPercent,
    };
  });
}
