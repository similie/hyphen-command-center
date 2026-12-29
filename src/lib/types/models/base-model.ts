
// Define the form field type
export type SelectOptionValues = {
  name: string;
  value: number | string | undefined;
};
// this ensures we can use it in the frontend
export type UUID = `${string}-${string}-${string}-${string}-${string}`;
export interface BaseModel {
  id: number;
  created_at: Date;
  updated_at: Date;
}

export interface BaseUIDModel {
  uid: UUID; // TODO: needs to be UUID
  created_at: Date | number;
  updated_at: Date | number;
}
