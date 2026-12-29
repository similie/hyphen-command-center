export const appFileBase = (fileName: string, params?: any) => {
  return `/api/v1/documents/app/${fileName}${
    params ? "?" + new URLSearchParams(params).toString() : ""
  }`;
};

// 1. Convert File to Base64
// 2. Convert Base64 back to Blob
// 3. Convert Blob back to File
