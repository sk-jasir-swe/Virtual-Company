export async function sendInvitationEmail(params: {
  to: string;
  companyName: string;
  inviterName: string;
  roleName: string;
  inviteUrl: string;
}): Promise<{ delivered: boolean }> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM ?? 'Virtual Office <noreply@localhost>';

  if (!apiKey) {
    console.info(
      `[Invite Email (dev mode)] To: ${params.to} | Company: ${params.companyName} | Link: ${params.inviteUrl}`,
    );
    return { delivered: false };
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: `${params.inviterName} invited you to ${params.companyName}'s Virtual Office`,
        html: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, sans-serif; color: #1A1917; max-width: 520px; margin: 0 auto; padding: 32px 24px;">
            <p style="font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; color: #6B665D; margin: 0 0 12px;">Workspace Invitation</p>
            <h1 style="font-size: 22px; font-weight: 600; margin: 0 0 16px;">Join ${params.companyName}</h1>
            <p style="font-size: 15px; line-height: 1.6; color: #423F39; margin: 0 0 24px;">
              ${params.inviterName} has invited you to join the <strong>${params.companyName}</strong> virtual office as <strong>${params.roleName}</strong>.
            </p>
            <a href="${params.inviteUrl}" style="display: inline-block; background: #1A1917; color: #FAF9F6; text-decoration: none; font-size: 14px; font-weight: 500; padding: 11px 20px; border-radius: 6px;">
              Accept Invitation &amp; Enter Office
            </a>
            <p style="font-size: 12px; color: #8F897E; margin-top: 28px;">This invitation expires in 7 days.</p>
          </div>
        `,
      }),
    });
    return { delivered: res.ok };
  } catch {
    return { delivered: false };
  }
}
