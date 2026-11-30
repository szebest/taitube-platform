import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
const [videoId, vtt] = process.argv.slice(2);
const s3 = new S3Client({ endpoint: 'http://localhost:9000', region: 'us-east-1', forcePathStyle: true, credentials: { accessKeyId: 'minioadmin', secretAccessKey: 'minioadmin' } });
await s3.send(new PutObjectCommand({ Bucket: 'public', Key: `videos/${videoId}/captions/en/captions.vtt`, Body: vtt, ContentType: 'text/vtt' }));
