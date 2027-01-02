import fs from 'fs';
import path from 'path';
import { htmlToPdf } from './pdf';
import { sendMail, mailConfigured } from './mailer';
import { freeMonths } from './membershipPlans';

interface MembershipEmailData {
  to: string;
  name: string;
  tier: string;
  duration: string;
  amount: number;
  orderId: string;
  expiresAt?: string;
  locale?: string;
}

const TIER_LABEL: Record<string, string> = {
  bronze: 'Bronce', silver: 'Plata', gold: 'Oro', vip: 'VIP',
  escape: 'MAKAY Escape', lifestyle: 'MAKAY Lifestyle', signature: 'MAKAY Signature',
};
const NEW_PLAN_TIERS = ['escape', 'lifestyle', 'signature'];
const DURATION_LABEL: Record<string, string> = {
  mensual: '1 mes', trimestral: '3 meses', semestral: '6 meses', anual: '12 meses',
};

export async function sendMembershipWelcomeEmail(data: MembershipEmailData) {
  if (!mailConfigured()) return;

  const tierLabel = TIER_LABEL[data.tier] ?? data.tier;
  const free = freeMonths(data.tier, data.duration);
  const durationLabel = (DURATION_LABEL[data.duration] ?? data.duration) + (free ? ` + ${free} meses gratis` : '');

  const detailRows: [string, string][] = [
    ['Plan', tierLabel],
    ['Duración', durationLabel],
    ['Monto', `$${data.amount.toFixed(2)}`],
    ['Orden', `#${data.orderId}`],
  ];
  if (data.expiresAt) detailRows.push(['Vence', new Date(data.expiresAt).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' })]);
  const detailRowsHtml = detailRows.map(([k, v]) => `
    <tr>
      <td style="font-family:Arial,sans-serif;font-size:13px;color:#9c8070;padding:7px 0;border-bottom:1px solid #ede5da;width:40%;">${k}</td>
      <td style="font-family:Arial,sans-serif;font-size:13px;font-weight:700;color:#2C2C2C;padding:7px 0;border-bottom:1px solid #ede5da;text-align:right;">${v}</td>
    </tr>
  `).join('');

  await sendMail({
    to: data.to,
    subject: `Bienvenido a Makay — Ya eres parte de nuestro Close Friends`,
    html: `
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /></head>
      <body style="margin:0;padding:0;background:#fff8f0;font-family:Georgia,serif;">
        <div style="max-width:580px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden;margin-top:32px;box-shadow:0 4px 20px rgba(0,0,0,0.08);">

          <!-- Header -->
          <div style="background:linear-gradient(135deg,#1e1611,#2c1f14);padding:32px;text-align:center;">
            <div style="display:inline-block;background:#ffffff;border-radius:10px;padding:12px 24px;margin-bottom:16px;">
              <img src="https://makaystore-sandy.vercel.app/images/makay-logo.png" alt="Makay Playa Cuacuco" width="180" style="display:block;height:auto;max-width:180px;" />
            </div>
            <p style="font-family:Arial,sans-serif;font-size:11px;font-weight:700;letter-spacing:0.22em;text-transform:uppercase;color:rgba(255,255,255,0.45);margin:0;">Membresía ${tierLabel} · Close Friends</p>
          </div>

          <!-- Body -->
          <div style="padding:40px 32px;">
            <h1 style="font-family:Georgia,serif;font-size:26px;font-weight:700;color:#2C2C2C;margin:0 0 8px;">¡Hola, ${data.name}!</h1>
            <p style="font-family:Arial,sans-serif;font-size:15px;color:#6B5C4E;line-height:1.65;margin:0 0 20px;">
              Que alegría saber que formas parte de nuestro close friends. Queríamos tomarnos un segundo para darte la bienvenida oficial a Makay, nuestro círculo más cercano y exclusivo.
            </p>
            <p style="font-family:Arial,sans-serif;font-size:15px;color:#6B5C4E;line-height:1.65;margin:0 0 28px;">
              Si estás recibiendo este correo, es porque eres parte fundamental de la casa. Queremos premiar tu fidelidad y mantener una conexión mucho más directa contigo.
            </p>

            <!-- What it means -->
            <div style="background:#1e1611;border-radius:12px;padding:24px 28px;margin-bottom:28px;">
              <p style="font-family:Arial,sans-serif;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.12em;color:#D4A574;margin:0 0 16px;">¿Qué significa ser un Miembro Makay?</p>
              <p style="font-family:Arial,sans-serif;font-size:13px;color:rgba(255,255,255,0.75);margin:0 0 12px;line-height:1.6;">A partir de hoy, tienes acceso prioritario a todo lo que pase tras bambalinas:</p>
              ${[
                ['Reservas con Prioridad', 'Acceso antes que nadie a mesas en fechas especiales y eventos exclusivos.'],
                ['Beneficios Exclusivos', 'Cortesías especiales, degustaciones a puerta cerrada y promociones que nunca publicaremos de forma abierta.'],
                ['Primicias & Vibe', 'Entérate antes que el resto sobre nuestros nuevos menús, DJs invitados y fiestas temáticas.'],
                ['Trato Directo', 'Un canal abierto y directo para tus peticiones especiales cuando nos visites.'],
              ].map(([title, desc]) => `
                <div style="display:flex;gap:10px;margin-bottom:10px;">
                  <div style="flex:1;">
                    <p style="font-family:Arial,sans-serif;font-size:13px;font-weight:700;color:#D4A574;margin:0 0 2px;">${title}</p>
                    <p style="font-family:Arial,sans-serif;font-size:12px;color:rgba(255,255,255,0.6);margin:0;line-height:1.5;">${desc}</p>
                  </div>
                </div>
              `).join('')}
            </div>

            <!-- Membership includes -->
            <div style="background:#f9f4ef;border-radius:12px;padding:20px 24px;margin-bottom:24px;">
              <p style="font-family:Arial,sans-serif;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;color:#9c8070;margin:0 0 12px;">Lo que incluye tu Membresía ${tierLabel}</p>
              <table style="width:100%;border-collapse:collapse;">${detailRowsHtml}</table>
              <div style="padding:8px 0;border-bottom:1px solid #ede5da;">
                <p style="font-family:Arial,sans-serif;font-size:13px;font-weight:700;color:#2C2C2C;margin:0 0 2px;">Días cedibles y personas autorizadas</p>
                <p style="font-family:Arial,sans-serif;font-size:12px;color:#9c8070;margin:0;line-height:1.5;">Tus autorizados pueden venir sin ti: hasta 4 personas usando un día cedible. En visita personal, puedes venir con hasta 3 invitados.</p>
              </div>
              <div style="padding:8px 0;">
                <p style="font-family:Arial,sans-serif;font-size:13px;font-weight:700;color:#2C2C2C;margin:0 0 2px;">Cómo funcionan los días</p>
                <p style="font-family:Arial,sans-serif;font-size:12px;color:#9c8070;margin:0;line-height:1.5;">Un día equivale a una reserva para hasta 4 personas. Primera fila, tipis, consumo y eventos especiales se contratan aparte.</p>
              </div>
            </div>

            <!-- Tier benefits -->
            <div style="background:#f9f4ef;border-radius:12px;padding:20px 24px;margin-bottom:28px;">
              <p style="font-family:Arial,sans-serif;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;color:#9c8070;margin:0 0 12px;">Tus Beneficios Exclusivos — Membresía ${tierLabel}</p>
              ${NEW_PLAN_TIERS.includes(data.tier) ? TIER_BENEFITS_ES[data.tier].map(b => `
                <p style="font-family:Arial,sans-serif;font-size:13px;color:#2C2C2C;margin:0 0 8px;">✓ ${b}</p>`).join('')
              : data.tier === 'bronze' ? `
                <p style="font-family:Arial,sans-serif;font-size:13px;color:#2C2C2C;margin:0 0 8px;">✓ 10% de descuento en todos nuestros productos y servicios</p>
                <p style="font-family:Arial,sans-serif;font-size:13px;color:#2C2C2C;margin:0 0 8px;">✓ Priority Access: Reservas prioritarias en fechas especiales y eventos</p>
                <p style="font-family:Arial,sans-serif;font-size:13px;color:#2C2C2C;margin:0;">✓ Acceso Exclusivo: Invitación a nuestras catas y eventos cerrados</p>
              ` : data.tier === 'silver' ? `
                <p style="font-family:Arial,sans-serif;font-size:13px;color:#2C2C2C;margin:0 0 8px;">✓ Toldo GRATIS durante la temporada baja</p>
                <p style="font-family:Arial,sans-serif;font-size:13px;color:#2C2C2C;margin:0 0 8px;">✓ 10% de descuento en todos nuestros productos y servicios</p>
                <p style="font-family:Arial,sans-serif;font-size:13px;color:#2C2C2C;margin:0 0 8px;">✓ Priority Access: Reservas prioritarias en fechas especiales y eventos</p>
                <p style="font-family:Arial,sans-serif;font-size:13px;color:#2C2C2C;margin:0;">✓ Acceso Exclusivo: Invitación a nuestras catas y eventos cerrados</p>
              ` : `
                <p style="font-family:Arial,sans-serif;font-size:13px;color:#2C2C2C;margin:0 0 8px;">✓ Toldo GRATIS durante la temporada baja</p>
                <p style="font-family:Arial,sans-serif;font-size:13px;color:#2C2C2C;margin:0 0 8px;">✓ 10% de descuento en todos nuestros productos y servicios</p>
                <p style="font-family:Arial,sans-serif;font-size:13px;color:#2C2C2C;margin:0 0 8px;">✓ Priority Access: Reservas prioritarias en fechas especiales y eventos</p>
                <p style="font-family:Arial,sans-serif;font-size:13px;color:#2C2C2C;margin:0 0 8px;">✓ Acceso Exclusivo: Invitación a nuestras catas y eventos cerrados</p>
                <p style="font-family:Arial,sans-serif;font-size:13px;color:#2C2C2C;margin:0 0 8px;">✓ Acceso Deportivo GRATIS: Canchas de Beach Tennis y Voleibol de playa</p>
                <p style="font-family:Arial,sans-serif;font-size:13px;color:#2C2C2C;margin:0;">✓ Descuentos Exclusivos en todas nuestras marcas aliadas</p>
              `}
            </div>

            <!-- Instagram tip -->
            <div style="border-left:3px solid #D4A574;padding:12px 16px;margin-bottom:28px;background:#fffaf5;border-radius:0 8px 8px 0;">
              <p style="font-family:Arial,sans-serif;font-size:13px;color:#6B5C4E;margin:0;line-height:1.6;">
                <strong>Tip de miembro:</strong> Asegúrate de seguirnos en Instagram (<strong>@makaybeachclub</strong>) y estar atento a nuestras historias con la etiqueta verde de Close Friends, donde estaremos anunciando las próximas catas y beneficios sorpresas.
              </p>
            </div>

            <p style="font-family:Arial,sans-serif;font-size:15px;color:#6B5C4E;line-height:1.6;margin:0 0 28px;">
              Estamos listos para hacer de tu próxima visita algo inolvidable. ¡Gracias por ser parte de la familia Makay!
            </p>
            <p style="font-family:Arial,sans-serif;font-size:14px;color:#6B5C4E;margin:0 0 4px;">Nos vemos muy pronto,</p>
            <p style="font-family:Georgia,serif;font-size:16px;font-weight:700;color:#2C2C2C;margin:0 0 28px;">El equipo de Makay</p>

            <a href="https://wa.me/584142966058" style="display:inline-block;padding:14px 32px;background:#D4A574;color:#fff;text-decoration:none;border-radius:100px;font-family:Arial,sans-serif;font-weight:700;font-size:14px;">
              Reservar en WhatsApp VIP
            </a>
          </div>

          <!-- Footer -->
          <div style="padding:24px 32px;border-top:1px solid #f0e8de;text-align:center;">
            <p style="font-family:Arial,sans-serif;font-size:11px;color:#b0a090;margin:0;">
              Makay Beach Club · Membresía ${tierLabel} activada · Vigencia: ${durationLabel}
            </p>
          </div>
        </div>
        ${legalFooterHtml('es')}
      </body>
      </html>
    `,
  });
}

const TIER_BENEFITS_ES: Record<string, string[]> = {
  escape: [
    'Vigencia de 12 meses, pago único de US$300.',
    '36 días de playa al año.',
    'Hasta 12 días cedibles a tus invitados, dentro del total.',
    'Toldo estándar para 4, toallas, baños y duchas.',
    '20% en alimentos y bebidas elegibles.',
    'Credencial digital y autorizaciones de invitados.',
    'Reservas web.',
    'Aliados activos y agenda del club.',
    'Bienvenida de miembro.',
  ],
  lifestyle: [
    'Vigencia de 12 meses, US$480 al año.',
    '72 días de playa al año.',
    'Hasta 24 días cedibles a tus invitados, dentro del total.',
    'Toldo estándar para 4, toallas, baños y duchas.',
    '20% en alimentos y bebidas elegibles.',
    'Credencial digital, autorizaciones de invitados y reservas web.',
    'Aliados activos, agenda del club y bienvenida de miembro.',
    'Preventas y preferencias guardadas.',
    '1 upgrade de ubicación al año.',
  ],
  signature: [
    'Vigencia de 12 meses: US$60 al mes con compromiso de 12 meses, o US$600 en pago anual.',
    '3 meses gratis en pago anual: tu membresía dura 15 meses, sin cambio de precio.',
    'Uso personal frecuente con reserva.',
    '36 días cedibles a tus invitados, aparte de tu uso personal. En pago mensual se liberan 3 días por cuota pagada.',
    'Toldo estándar para 4, toallas, baños y duchas.',
    '20% en alimentos y bebidas elegibles.',
    'Atención personalizada.',
    'Reservas y preventas anticipadas.',
    '2 upgrades de ubicación al año.',
    '25% en estadías MAKAY y 25% en vehículos MAKAY.',
    'Acceso al gimnasio cuando abra.',
    'Credencial digital, autorizaciones de invitados, aliados activos y agenda del club.',
  ],
  bronze: [
    '10% de descuento en todos los productos y servicios.',
    'Priority Access: reservas prioritarias en fechas especiales y eventos.',
    'Acceso Exclusivo: invitación a catas y eventos cerrados.',
  ],
  silver: [
    'Toldo GRATIS durante la temporada baja.',
    '10% de descuento en todos los productos y servicios.',
    'Priority Access: reservas prioritarias en fechas especiales y eventos.',
    'Acceso Exclusivo: invitación a catas y eventos cerrados.',
  ],
  gold: [
    'Toldo GRATIS durante la temporada baja.',
    '10% de descuento en todos los productos y servicios.',
    'Priority Access: reservas prioritarias en fechas especiales y eventos.',
    'Acceso Exclusivo: invitación a catas y eventos cerrados.',
    'Acceso Deportivo GRATIS: Beach Tennis y Voleibol de playa.',
    'Descuentos Exclusivos en marcas aliadas.',
  ],
  vip: [
    'Toldo GRATIS durante la temporada baja.',
    '10% de descuento en todos los productos y servicios.',
    'Priority Access: reservas prioritarias en fechas especiales y eventos.',
    'Acceso Exclusivo: invitación a catas y eventos cerrados.',
    'Acceso Deportivo GRATIS: Beach Tennis y Voleibol de playa.',
    'Descuentos Exclusivos en marcas aliadas.',
    'Atención VIP personalizada y acceso a eventos privados.',
  ],
};

const TIER_BENEFITS_EN: Record<string, string[]> = {
  escape: [
    'Valid for 12 months, single payment of US$300.',
    '36 beach days a year.',
    'Up to 12 days transferable to your guests, within the total.',
    'Standard awning for 4, towels, restrooms and showers.',
    '20% off eligible food and drinks.',
    'Digital credential and guest authorizations.',
    'Web reservations.',
    'Active partners and club agenda.',
    'Member welcome.',
  ],
  lifestyle: [
    'Valid for 12 months, US$480 per year.',
    '72 beach days a year.',
    'Up to 24 days transferable to your guests, within the total.',
    'Standard awning for 4, towels, restrooms and showers.',
    '20% off eligible food and drinks.',
    'Digital credential, guest authorizations and web reservations.',
    'Active partners, club agenda and member welcome.',
    'Presales and saved preferences.',
    '1 location upgrade per year.',
  ],
  signature: [
    'Valid for 12 months: US$60 per month with a 12-month commitment, or US$600 paid yearly.',
    '3 free months on yearly payment: your membership lasts 15 months, same price.',
    'Frequent personal use with a reservation.',
    '36 transferable guest days, separate from your personal use. On monthly payment, 3 days unlock per fee paid.',
    'Standard awning for 4, towels, restrooms and showers.',
    '20% off eligible food and drinks.',
    'Personal attention.',
    'Early reservations and presales.',
    '2 location upgrades per year.',
    '25% off MAKAY stays and 25% off MAKAY vehicles.',
    'Gym access once it opens.',
    'Digital credential, guest authorizations, active partners and club agenda.',
  ],
  bronze: [
    '10% discount on all products and services.',
    'Priority Access: priority reservations for special dates and events.',
    'Exclusive Access: invitation to private tastings and closed-door events.',
  ],
  silver: [
    'FREE beach umbrella during the low season.',
    '10% discount on all products and services.',
    'Priority Access: priority reservations for special dates and events.',
    'Exclusive Access: invitation to private tastings and closed-door events.',
  ],
  gold: [
    'FREE beach umbrella during the low season.',
    '10% discount on all products and services.',
    'Priority Access: priority reservations for special dates and events.',
    'Exclusive Access: invitation to private tastings and closed-door events.',
    'FREE Sports Access: Beach Tennis and Beach Volleyball courts.',
    'Exclusive discounts at all partner brands.',
  ],
  vip: [
    'FREE beach umbrella during the low season.',
    '10% discount on all products and services.',
    'Priority Access: priority reservations for special dates and events.',
    'Exclusive Access: invitation to private tastings and closed-door events.',
    'FREE Sports Access: Beach Tennis and Beach Volleyball courts.',
    'Exclusive discounts at all partner brands.',
    'Personalized VIP service and access to private events.',
  ],
};

const DURATION_LABEL_EN: Record<string, string> = {
  mensual: '1 month', trimestral: '3 months', semestral: '6 months', anual: '12 months',
};

function legalFooterHtml(locale: string = 'es'): string {
  const isEs = locale !== 'en';
  return isEs ? `
    <div style="margin-top:32px;padding:24px 32px;border-top:1px solid #ede5da;background:#fdfaf7;font-family:Arial,sans-serif;font-size:11px;color:#a09080;line-height:1.7;text-align:center;">
      <p style="margin:0 0 12px;">
        Nunca le pediremos información personal, como contraseñas, datos bancarios o números de identificación por correo electrónico.
        Si recibe un mensaje sospechoso que dice ser de Makay Beach Club y no es el destinatario de este correo,
        no haga clic en ningún enlace. En su lugar, repórtelo a
        <a href="mailto:ap.bymakay@gmail.com" style="color:#D4A574;text-decoration:none;">ap.bymakay@gmail.com</a> y luego elimínelo.
      </p>
      <p style="margin:0 0 12px;">
        Por favor, no responda directamente a este mensaje — es un correo generado de forma automática.
        Para comunicarse con nosotros, escríbanos a
        <a href="mailto:ap.bymakay@gmail.com" style="color:#D4A574;text-decoration:none;">ap.bymakay@gmail.com</a>
        o contáctenos por WhatsApp al <strong>+58 414 296 6058</strong>.
      </p>
      <p style="margin:0 0 4px;color:#c0b0a0;">
        <strong>Aviso de privacidad:</strong> La información contenida en este correo es confidencial y está dirigida exclusivamente al destinatario indicado.
        Su uso, divulgación o reproducción no autorizada está prohibida.
      </p>
      <p style="margin:8px 0 0;color:#b0a090;">
        Makay Playa Cuacuco &nbsp;&middot;&nbsp; <a href="https://makaystore-sandy.vercel.app" style="color:#D4A574;text-decoration:none;">makaystore.com</a>
        &nbsp;&middot;&nbsp; &copy; ${new Date().getFullYear()} Makay Beach Club. Todos los derechos reservados.
      </p>
    </div>
  ` : `
    <div style="margin-top:32px;padding:24px 32px;border-top:1px solid #ede5da;background:#fdfaf7;font-family:Arial,sans-serif;font-size:11px;color:#a09080;line-height:1.7;text-align:center;">
      <p style="margin:0 0 12px;">
        We will never ask for personal information such as passwords, banking details, or identification numbers by email.
        If you receive a suspicious message claiming to be from Makay Beach Club and you are not the intended recipient,
        do not click any links. Instead, report it to
        <a href="mailto:ap.bymakay@gmail.com" style="color:#D4A574;text-decoration:none;">ap.bymakay@gmail.com</a> and delete it.
      </p>
      <p style="margin:0 0 12px;">
        Please do not reply directly to this message — it was generated automatically.
        To contact us, email <a href="mailto:ap.bymakay@gmail.com" style="color:#D4A574;text-decoration:none;">ap.bymakay@gmail.com</a>
        or reach us on WhatsApp at <strong>+58 414 296 6058</strong>.
      </p>
      <p style="margin:0 0 4px;color:#c0b0a0;">
        <strong>Privacy notice:</strong> The information in this email is confidential and intended solely for the named recipient.
        Unauthorized use, disclosure, or reproduction is prohibited.
      </p>
      <p style="margin:8px 0 0;color:#b0a090;">
        Makay Playa Cuacuco &nbsp;&middot;&nbsp; <a href="https://makaystore-sandy.vercel.app" style="color:#D4A574;text-decoration:none;">makaystore.com</a>
        &nbsp;&middot;&nbsp; &copy; ${new Date().getFullYear()} Makay Beach Club. All rights reserved.
      </p>
    </div>
  `;
}

function loadTemplate(filename: string): string {
  try {
    return fs.readFileSync(path.join(process.cwd(), 'src', 'emails', filename), 'utf-8');
  } catch {
    return '';
  }
}

function renderTemplate(template: string, vars: Record<string, string>): string {
  return Object.entries(vars).reduce(
    (html, [key, value]) => html.replaceAll(`{{${key}}}`, value),
    template
  );
}

export async function sendMembershipContractEmail(data: MembershipEmailData) {
  if (!mailConfigured()) return;

  const locale = data.locale ?? 'es';
  const isEs = locale !== 'en';

  const tierLabel = TIER_LABEL[data.tier] ?? data.tier;
  const free = freeMonths(data.tier, data.duration);
  const durationLabel = isEs
    ? (DURATION_LABEL[data.duration] ?? data.duration) + (free ? ` + ${free} meses gratis` : '')
    : (DURATION_LABEL_EN[data.duration] ?? data.duration) + (free ? ` + ${free} free months` : '');

  const dateLocale = isEs ? 'es' : 'en';
  const issuedDate = new Date().toLocaleDateString(dateLocale, { day: 'numeric', month: 'long', year: 'numeric' });
  const expiresDate = data.expiresAt
    ? new Date(data.expiresAt).toLocaleDateString(dateLocale, { day: 'numeric', month: 'long', year: 'numeric' })
    : '—';

  const benefitsMap = isEs ? TIER_BENEFITS_ES : TIER_BENEFITS_EN;
  const benefitsList = (benefitsMap[data.tier] ?? benefitsMap.bronze)
    .map(b => `<li>${b}</li>`).join('');

  // Build full contract HTML for PDF
  const contractTemplate = loadTemplate(isEs ? 'contract-es.html' : 'contract-en.html');
  const contractHtml = renderTemplate(contractTemplate, {
    ORDER_ID: data.orderId,
    NAME: data.name,
    EMAIL: data.to,
    AMOUNT: data.amount.toFixed(2),
    TIER_LABEL: tierLabel,
    DURATION_LABEL: durationLabel,
    ISSUED_DATE: issuedDate,
    EXPIRES_DATE: expiresDate,
    BENEFITS_LIST: benefitsList,
  });

  // Generate PDF
  let pdfBuffer: Buffer | null = null;
  try {
    pdfBuffer = await htmlToPdf(contractHtml);
  } catch {
    // PDF generation non-fatal — still send the email without attachment
  }

  // New plan names already start with MAKAY.
  const brandedTier = tierLabel.startsWith('MAKAY') ? tierLabel : `Makay ${tierLabel}`;

  // Short legal notice body
  const subject = isEs
    ? `Contrato y Comprobante — Membresía ${brandedTier} #${data.orderId}`
    : `Membership Agreement & Receipt — ${brandedTier} #${data.orderId}`;

  const bodyHtml = isEs ? `
    <!DOCTYPE html>
    <html><head><meta charset="utf-8"/></head>
    <body style="margin:0;padding:0;background:#f5efe5;font-family:Arial,sans-serif;">
    <div style="max-width:580px;margin:32px auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,0.09);">
      <div style="background:linear-gradient(135deg,#1e1611,#2c1f14);padding:32px;text-align:center;">
        <div style="display:inline-block;background:#fff;border-radius:10px;padding:12px 24px;margin-bottom:14px;">
          <img src="https://makaystore-sandy.vercel.app/images/makay-logo.png" alt="Makay" width="170" style="display:block;height:auto;" />
        </div>
        <p style="font-family:Arial,sans-serif;font-size:11px;font-weight:700;letter-spacing:0.22em;text-transform:uppercase;color:rgba(255,255,255,0.4);margin:0;">Contrato de Membresía</p>
      </div>
      <div style="padding:36px 36px 32px;">
        <p style="font-family:Georgia,serif;font-size:20px;font-weight:700;color:#2C2C2C;margin:0 0 16px;">Hola, ${data.name}.</p>
        <p style="font-family:Arial,sans-serif;font-size:14px;color:#6B5C4E;line-height:1.7;margin:0 0 24px;">
          Adjunto a este correo encontrarás tu <strong>contrato de membresía</strong> y comprobante de pago en formato PDF. Te recomendamos guardarlo para tu referencia.
        </p>
        <div style="background:#f9f4ef;border-radius:12px;padding:20px 24px;margin-bottom:24px;">
          <table style="width:100%;border-collapse:collapse;">
            <tr><td style="font-family:Arial,sans-serif;font-size:12px;color:#9c8070;padding:5px 0;">Membresía</td><td style="font-family:Arial,sans-serif;font-size:13px;font-weight:700;color:#2C2C2C;text-align:right;padding:5px 0;">${tierLabel} · ${durationLabel}</td></tr>
            <tr><td style="font-family:Arial,sans-serif;font-size:12px;color:#9c8070;padding:5px 0;">Orden</td><td style="font-family:Arial,sans-serif;font-size:13px;font-weight:700;color:#2C2C2C;text-align:right;padding:5px 0;">#${data.orderId}</td></tr>
            <tr><td style="font-family:Arial,sans-serif;font-size:12px;color:#9c8070;padding:5px 0;">Monto pagado</td><td style="font-family:Georgia,serif;font-size:15px;font-weight:700;color:#D4A574;text-align:right;padding:5px 0;">$${data.amount.toFixed(2)}</td></tr>
            <tr><td style="font-family:Arial,sans-serif;font-size:12px;color:#9c8070;padding:5px 0;">Vigencia</td><td style="font-family:Arial,sans-serif;font-size:13px;color:#2C2C2C;text-align:right;padding:5px 0;">${issuedDate} – ${expiresDate}</td></tr>
          </table>
        </div>
        <p style="font-family:Arial,sans-serif;font-size:13px;color:#6B5C4E;line-height:1.7;margin:0 0 8px;">
          Al adquirir esta membresía, <strong>${data.name}</strong> declaró haber leído y aceptado los términos y condiciones establecidos en el contrato adjunto, incluyendo la política de no reembolso y las cláusulas de limitación de responsabilidad.
        </p>
        <p style="font-family:Arial,sans-serif;font-size:12px;color:#9c8070;margin:0 0 28px;">
          Aceptación registrada electrónicamente · ${issuedDate}
        </p>
        <a href="https://wa.me/584142966058" style="display:inline-block;padding:12px 28px;background:#D4A574;color:#fff;text-decoration:none;border-radius:100px;font-family:Arial,sans-serif;font-weight:700;font-size:13px;">WhatsApp · +58 414 296 6058</a>
      </div>
      <div style="padding:18px 36px;border-top:1px solid #f0e8de;text-align:center;background:#fdfaf7;">
        <p style="font-family:Arial,sans-serif;font-size:11px;color:#b0a090;margin:0;">Makay Playa Cuacuco · Orden #${data.orderId} · ${issuedDate}</p>
      </div>
    </div>
    ${legalFooterHtml('es')}
    </body></html>
  ` : `
    <!DOCTYPE html>
    <html><head><meta charset="utf-8"/></head>
    <body style="margin:0;padding:0;background:#f5efe5;font-family:Arial,sans-serif;">
    <div style="max-width:580px;margin:32px auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,0.09);">
      <div style="background:linear-gradient(135deg,#1e1611,#2c1f14);padding:32px;text-align:center;">
        <div style="display:inline-block;background:#fff;border-radius:10px;padding:12px 24px;margin-bottom:14px;">
          <img src="https://makaystore-sandy.vercel.app/images/makay-logo.png" alt="Makay" width="170" style="display:block;height:auto;" />
        </div>
        <p style="font-family:Arial,sans-serif;font-size:11px;font-weight:700;letter-spacing:0.22em;text-transform:uppercase;color:rgba(255,255,255,0.4);margin:0;">Membership Agreement</p>
      </div>
      <div style="padding:36px 36px 32px;">
        <p style="font-family:Georgia,serif;font-size:20px;font-weight:700;color:#2C2C2C;margin:0 0 16px;">Hello, ${data.name}.</p>
        <p style="font-family:Arial,sans-serif;font-size:14px;color:#6B5C4E;line-height:1.7;margin:0 0 24px;">
          Please find your <strong>membership agreement</strong> and payment receipt attached as a PDF. We recommend keeping it for your records.
        </p>
        <div style="background:#f9f4ef;border-radius:12px;padding:20px 24px;margin-bottom:24px;">
          <table style="width:100%;border-collapse:collapse;">
            <tr><td style="font-family:Arial,sans-serif;font-size:12px;color:#9c8070;padding:5px 0;">Membership</td><td style="font-family:Arial,sans-serif;font-size:13px;font-weight:700;color:#2C2C2C;text-align:right;padding:5px 0;">${tierLabel} · ${durationLabel}</td></tr>
            <tr><td style="font-family:Arial,sans-serif;font-size:12px;color:#9c8070;padding:5px 0;">Order</td><td style="font-family:Arial,sans-serif;font-size:13px;font-weight:700;color:#2C2C2C;text-align:right;padding:5px 0;">#${data.orderId}</td></tr>
            <tr><td style="font-family:Arial,sans-serif;font-size:12px;color:#9c8070;padding:5px 0;">Amount paid</td><td style="font-family:Georgia,serif;font-size:15px;font-weight:700;color:#D4A574;text-align:right;padding:5px 0;">$${data.amount.toFixed(2)}</td></tr>
            <tr><td style="font-family:Arial,sans-serif;font-size:12px;color:#9c8070;padding:5px 0;">Valid</td><td style="font-family:Arial,sans-serif;font-size:13px;color:#2C2C2C;text-align:right;padding:5px 0;">${issuedDate} – ${expiresDate}</td></tr>
          </table>
        </div>
        <p style="font-family:Arial,sans-serif;font-size:13px;color:#6B5C4E;line-height:1.7;margin:0 0 8px;">
          By purchasing this membership, <strong>${data.name}</strong> confirmed having read and accepted all terms and conditions in the attached agreement, including the non-refund policy and limitation of liability clauses.
        </p>
        <p style="font-family:Arial,sans-serif;font-size:12px;color:#9c8070;margin:0 0 28px;">
          Electronically accepted · ${issuedDate}
        </p>
        <a href="https://wa.me/584142966058" style="display:inline-block;padding:12px 28px;background:#D4A574;color:#fff;text-decoration:none;border-radius:100px;font-family:Arial,sans-serif;font-weight:700;font-size:13px;">WhatsApp · +58 414 296 6058</a>
      </div>
      <div style="padding:18px 36px;border-top:1px solid #f0e8de;text-align:center;background:#fdfaf7;">
        <p style="font-family:Arial,sans-serif;font-size:11px;color:#b0a090;margin:0;">Makay Playa Cuacuco · Order #${data.orderId} · ${issuedDate}</p>
      </div>
    </div>
    ${legalFooterHtml('en')}
    </body></html>
  `;

  await sendMail({
    to: data.to,
    subject,
    html: bodyHtml,
    attachments: pdfBuffer ? [{
      filename: `makay-contrato-${data.tier}-${data.orderId}.pdf`,
      content: pdfBuffer,
    }] : [],
  });
}
