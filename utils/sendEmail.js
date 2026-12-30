const nodemailer = require("nodemailer");

const sendEmail = async ({ to, subject, html }) => {
  const user = process.env.BREVO_USER;
  const pass = process.env.BREVO_PASS;
  const port = Number(process.env.BREVO_PORT) || 587;

  if (!user || !pass || !process.env.MAIL_FROM_EMAIL) {
    throw new Error("Brevo email configuration is incomplete.");
  }

  const transporter = nodemailer.createTransport({
    host: process.env.BREVO_HOST || "smtp-relay.brevo.com",
    port,
    secure: port === 465,

    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,

    auth: {
      user,
      pass,
    },
  });

  try {
    return await transporter.sendMail({
      from: {
        name: process.env.MAIL_FROM_NAME || "KeyDEST",
        address: process.env.MAIL_FROM_EMAIL,
      },
      to,
      subject,
      html,
    });
  } catch (error) {
    console.error("Brevo email sending failed:", {
      code: error.code,
      responseCode: error.responseCode,
      message: error.message,
    });

    throw error;
  } finally {
    transporter.close();
  }
};

module.exports = sendEmail;