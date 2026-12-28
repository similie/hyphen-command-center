// Stands in for Amazon SES: accepts every email and keeps it for the tests.
import { createServer } from "node:http";

const unwrap = (raw) => {
  // Enough MIME for what nodemailer writes: quoted-printable or base64 parts.
  const parts = raw.split(/\r?\n--[^\r\n]+\r?\n/).slice(1);
  return (parts.length ? parts : [raw])
    .map((part) => {
      const [head, ...rest] = part.split(/\r?\n\r?\n/);
      const body = rest.join("\n\n");
      if (/base64/i.test(head)) return Buffer.from(body.replace(/\s/g, ""), "base64").toString();
      return body.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
    })
    .join("\n");
};

export const startMailbox = async () => {
  const mail = [];
  const appLog = [];
  const server = createServer(async (req, res) => {
    if (req.method === "GET") {
      res.setHeader("content-type", "application/json");
      return res.end(JSON.stringify(req.url === "/log" ? appLog : mail));
    }
    let body = "";
    for await (const chunk of req) body += chunk;
    const form = new URLSearchParams(body);
    const raw = Buffer.from(form.get("RawMessage.Data") ?? "", "base64").toString();
    const to = form.get("Destinations.member.1") ?? raw.match(/^To: (.*)$/m)?.[1]?.trim();
    if (to?.startsWith("undeliverable")) {
      res.statusCode = 400;
      res.setHeader("content-type", "text/xml");
      return res.end(
        `<ErrorResponse xmlns="http://ses.amazonaws.com/doc/2010-12-01/"><Error><Type>Sender</Type><Code>MessageRejected</Code><Message>Not delivered</Message></Error></ErrorResponse>`,
      );
    }
    mail.push({
      to,
      subject: raw.match(/^Subject: (.*)$/m)?.[1]?.trim(),
      body: unwrap(raw).replaceAll("&amp;", "&"),
    });
    res.setHeader("content-type", "text/xml");
    res.end(
      `<SendRawEmailResponse xmlns="http://ses.amazonaws.com/doc/2010-12-01/"><SendRawEmailResult><MessageId>test-${mail.length}</MessageId></SendRawEmailResult><ResponseMetadata><RequestId>test</RequestId></ResponseMetadata></SendRawEmailResponse>`,
    );
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return {
    appLog,
    url: `http://127.0.0.1:${server.address().port}`,
    close: () => {
      server.closeAllConnections();
      return new Promise((r) => server.close(r));
    },
  };
};
