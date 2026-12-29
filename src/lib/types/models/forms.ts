import type { FormField } from "./base-model";

export interface FormModelValue
  extends Omit<
    FormField,
    "type" | "bindOn" | "validate" | "isDirty" | "template" | "hasError"
  > {
  // key: string; // Unique key for the form field
  type: FormTypeEnum;
  weight: number;
}

export enum FormTypeEnum {
  TEXT = "text",
  DATE = "date",
  NUMBER = "number",
  EMAIL = "email",
  TEXT_AREA = "textarea",
  RICH_TEXT = "rich_text",
  FILE_UPLOAD = "file_upload",
  RECORDS = "object",
  STRING_ARRAY = "array",
  CHECKBOX = "checkbox",
  CHECK_GROUP = "checkgroup",
  ROLE = "role",
  SELECT = "select",
  RADIO = "radio",
}

/**
 * export type FormField = {
   name: string;
   print?: string;
   label: string;
   type: string;
   value: any;
   required: boolean;
   max?: number;
   min?: number;
   pattern?: string;
   steps?: number;
   template?: Component<any>;
   props?: any;
   bindOn?: string[];
   selectOptions?: { name: string; value: number | string | undefined }[];
   validate?: (value: any) => boolean;
   placeholder?: string;
   errors?: Record<string, boolean>;
   isDirty?: boolean;
   hasError?: boolean;
 };
 
 */
