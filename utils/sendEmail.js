const nodemailer = require("nodemailer");

const sendEmail = async ({ to, subject, html }) => {
  const user = process.env.BREVO_USER;
  const pass = process.env.BREVO_PASS;

  if (!user || !pass || !process.env.MAIL_FROM_EMAIL) {
    throw new Error("Brevo email configuration is incomplete.");
  }

  const transporter = nodemailer.createTransport({
    host: process.env.BREVO_HOST || "smtp-relay.brevo.com",
    port: Number(process.env.BREVO_PORT) || 587,
    secure: Number(process.env.BREVO_PORT) === 465,
    auth: {
      user,
      pass,
    },
  });

  return transporter.sendMail({
    from: {
      name: process.env.MAIL_FROM_NAME || "KeyDEST",
      address: process.env.MAIL_FROM_EMAIL,
    },
    to,
    subject,
    html,
  });
};

module.exports = sendEmail;