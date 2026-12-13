declare module '@aws-sdk/client-s3' {
  export interface S3ClientConfig {
    region: string;
    endpoint: string;
    credentials: {
      accessKeyId: string;
      secretAccessKey: string;
    };
  }

  export interface PutObjectCommandInput {
    Bucket: string;
    Key: string;
    ContentType: string;
    CacheControl?: string;
  }

  export class S3Client {
    constructor(config: S3ClientConfig);
  }

  export class PutObjectCommand {
    constructor(input: PutObjectCommandInput);
  }
}
