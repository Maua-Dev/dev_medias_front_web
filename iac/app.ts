import { App, CfnOutput, CfnParameter, Duration, Stack } from "aws-cdk-lib";
import {
  Certificate,
  CertificateValidation,
} from "aws-cdk-lib/aws-certificatemanager";
import { Distribution, ViewerProtocolPolicy } from "aws-cdk-lib/aws-cloudfront";
import { S3BucketOrigin } from "aws-cdk-lib/aws-cloudfront-origins";
import {
  ARecord,
  AaaaRecord,
  HostedZone,
  RecordTarget,
} from "aws-cdk-lib/aws-route53";
import { CloudFrontTarget } from "aws-cdk-lib/aws-route53-targets";
import { BlockPublicAccess, Bucket } from "aws-cdk-lib/aws-s3";

const account = process.env.AWS_DEV_ACCOUNT_ID;
if (!account || !/^\d{12}$/.test(account))
  throw Error("Configure AWS_DEV_ACCOUNT_ID.");
if (
  process.env.CDK_DEFAULT_ACCOUNT &&
  process.env.CDK_DEFAULT_ACCOUNT !== account
) {
  throw Error("A conta AWS autenticada deve ser a conta dev.");
}
const app = new App();
const env = { account, region: "us-east-1" };
const zoneName = "dev.devmaua.com";
const domainName = `devmedias.${zoneName}`;

const stack = new Stack(app, "DevMediasWebDev", { env });
const zoneId = new CfnParameter(stack, "HostedZoneId", {
  allowedPattern: "Z[A-Z0-9]+",
});
const zone = HostedZone.fromHostedZoneAttributes(stack, "DevZone", {
  hostedZoneId: zoneId.valueAsString,
  zoneName,
});
const certificate = new Certificate(stack, "WebCertificate", {
  domainName,
  validation: CertificateValidation.fromDns(zone),
});
const bucket = new Bucket(stack, "WebAssets", {
  blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
  enforceSSL: true,
  versioned: true,
});
const distribution = new Distribution(stack, "WebDistribution", {
  certificate,
  domainNames: [domainName],
  defaultRootObject: "index.html",
  defaultBehavior: {
    origin: S3BucketOrigin.withOriginAccessControl(bucket),
    viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
  },
  errorResponses: [
    {
      httpStatus: 403,
      responseHttpStatus: 200,
      responsePagePath: "/index.html",
      ttl: Duration.seconds(0),
    },
  ],
});
const target = RecordTarget.fromAlias(new CloudFrontTarget(distribution));
new ARecord(stack, "WebDns", { zone, recordName: domainName, target });
new AaaaRecord(stack, "WebIpv6Dns", { zone, recordName: domainName, target });
new CfnOutput(stack, "BucketName", { value: bucket.bucketName });
new CfnOutput(stack, "DistributionId", { value: distribution.distributionId });
