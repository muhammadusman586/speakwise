import { DeleteObjectCommand, GetObjectCommand, ListObjectsV2Command, NoSuchKey, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { partName, partOf, type RecordingFiles } from "./files.js";

export interface BucketSettings {
  bucket: string;
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
}

export class BucketRecordingFiles implements RecordingFiles {
  private readonly bucket: string;
  private readonly client: S3Client;

  constructor({ bucket, endpoint, region, accessKeyId, secretAccessKey }: BucketSettings) {
    this.bucket = bucket;
    this.client = new S3Client({
      endpoint,
      region,
      credentials: { accessKeyId, secretAccessKey },
      forcePathStyle: true,
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
      maxAttempts: 2,
      requestHandler: { connectionTimeout: 3_000, requestTimeout: 15_000, throwOnRequestTimeout: true },
    });
  }

  async save(sessionId: string, data: Buffer, part = 0) {
    await this.client.send(new PutObjectCommand({
      Bucket: this.bucket,
      Key: partName(sessionId, part),
      Body: data,
      ContentType: "application/octet-stream",
    }));
  }

  async read(sessionId: string, part = 0) {
    try {
      const { Body } = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: partName(sessionId, part) }));
      return Body ? Buffer.from(await Body.transformToByteArray()) : null;
    } catch (err) {
      if (err instanceof NoSuchKey) return null;
      throw err;
    }
  }

  async sizes(sessionId: string) {
    partName(sessionId);
    const { Contents = [] } = await this.client.send(new ListObjectsV2Command({ Bucket: this.bucket, Prefix: `${sessionId}.` }));
    const sizes = new Map<number, number>();
    for (const { Key, Size } of Contents) {
      const part = Key ? partOf(sessionId, Key) : null;
      if (part !== null) sizes.set(part, Size ?? 0);
    }
    return sizes;
  }

  async remove(sessionId: string) {
    for (const part of (await this.sizes(sessionId)).keys()) {
      await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: partName(sessionId, part) }));
    }
  }
}
