import { ProtocolError } from "../../shared/protocol.ts";
import { ServiceTokens } from "../service-tokens/service.ts";

export abstract class NeuxusAuth {
  static async isValid(
    headers: Record<string, string | undefined>,
  ): Promise<boolean> {
    const header = headers.authorization ?? headers.Authorization ?? "";
    const bearer = header.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
    const apiKey =
      headers["x-api-key"]?.trim() ?? headers["X-Api-Key"]?.trim() ?? "";
    const presented = bearer || apiKey;
    if (!presented) return false;

    return ServiceTokens.isValid(presented);
  }

  static unauthorized(): never {
    throw new ProtocolError(
      401,
      "authentication_error",
      "invalid_token",
      "Unauthorized. Use a neuxus service token issued by the admin UI.",
    );
  }
}
