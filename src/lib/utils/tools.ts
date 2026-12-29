import type { UUID } from "$lib/types";
import CryptoJS from "crypto-js";
import { v4 } from "uuid";
import { generateFromEmail, generateUsername } from "unique-username-generator";
export const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

export const copyToClipboard = (text: string, cb: () => void) => {
  navigator.clipboard.writeText(text).then(cb);
};

export const generateRandomUsername = (
  email?: string,
  capitalize: boolean = false,
  separator: string = " ",
) => {
  if (email && emailRegex.test(email)) {
    return generateFromEmail(email, 0);
  }
  // blueWhale
  let username = generateUsername(separator, 0, 20);
  if (capitalize) {
    username = username
      .split(separator)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(separator);
  }
  return username;
};

export function isNumeric(str: string): boolean {
  if (typeof str !== "string") return false; // we only process strings
  const trimmed = str.trim();
  if (trimmed === "") return false;
  return !isNaN(Number(trimmed));
}

export const generateUniqueUUID = () => {
  return v4() as UUID;
};

export const extractFormToJson = <T extends Record<string, any> = {}>(
  form: FormData,
) => {
  const asObject = Object.fromEntries(form.entries());
  const data: any = {};
  for (const key of Object.keys(asObject)) {
    try {
      data[key] = JSON.parse(asObject[key] as string);
    } catch {
      data[key] = asObject[key];
    }
  }
  return data as T;
};

export const delay = (timeout = 1000) =>
  new Promise((resolve) => setTimeout(resolve, timeout));

export const generateUniqueId = (numBytes: number = 16): string => {
  const wordArray = CryptoJS.lib.WordArray.random(numBytes);
  // Convert the WordArray to a hexadecimal string
  return wordArray.toString(CryptoJS.enc.Hex);
};

export const isUUID = (value: string | UUID) => {
  const regex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return typeof value === "string" && regex.test(value);
};

export const fileToUint8Array = (file: File): Promise<Uint8Array> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const arrayBuffer = reader.result as ArrayBuffer;
      const uint8Array = new Uint8Array(arrayBuffer);
      resolve(uint8Array);
    };
    reader.onerror = () => {
      reject(new Error("Error reading file as ArrayBuffer"));
    };
    reader.readAsArrayBuffer(file);
  });
};





export const fileListToFile = async (file: File): Promise<File> => {
  const uint8Array = await fileToUint8Array(file);
  return new File([uint8Array as BlobPart], file.name, {
    type: file.type,
    lastModified: file.lastModified,
  });
};

export const formatMessageServerMessage = (message: string) => {
  const backup = "Failed to send verification email";
  if (!message) {
    return backup;
  }

  try {
    const errMessage = JSON.parse(message);
    if (errMessage?.error) {
      return errMessage.error;
    }
    if (errMessage?.message) {
      return errMessage.message;
    }
    throw new Error("Not known json");
  } catch {
    return message;
  }
};

export function decodeBufferJson(json: {
  type: string;
  data: number[];
}): string {
  if (!json || json.type !== "Buffer" || !Array.isArray(json.data)) {
    throw new Error("Invalid buffer JSON format");
  }

  const uint8 = new Uint8Array(json.data);
  const decoder = new TextDecoder("utf-8");
  return decoder.decode(uint8);
}
