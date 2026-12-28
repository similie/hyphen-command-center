import { UserRoles } from "$lib";
import { UserQuery, OtpQuery } from "$lib/server/db/query";
import { error, json, type RequestHandler } from "@sveltejs/kit";

export const POST: RequestHandler = async (event) => {
  const issued = Date.now();
  const { identifier, password } = await event.request.json();
  const uQuery = new UserQuery();
  const user = await uQuery.login({ identifier, password });
  if (!user) {
    throw error(401, "Wrong username or password");
  }
  if (user.role < UserRoles.USER) {
    return json({ success: false, pending: true }, { status: 403 });
  }

  const config = await event.locals.config();
  let token: string | undefined;
  let trusted = false;
  if (config?.twoFactorAuth) {
    trusted = !!event.cookies.get(UserQuery.TRUSTED_BROWSER);
    if (!trusted) {
      const reg = new OtpQuery();
      await reg.loginOtp(user);
    } else {
      token = await UserQuery.buildUserToken(user);
    }
  }
  return uQuery.setLoginCookie(user, trusted, token, issued);
};
