import { App, CfnOutput, CfnParameter, Duration, Fn, Stack } from "aws-cdk-lib";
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
  PublicHostedZone,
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
const domainName = "devmedias-dev.devmaua.com";

const dns = new Stack(app, "DevMediasWebDnsDev", { env });
const hostedZone = new PublicHostedZone(dns, "DevZone", {
  zoneName: domainName,
});
new CfnOutput(dns, "HostedZoneId", { value: hostedZone.hostedZoneId });
new CfnOutput(dns, "NameServers", {
  value: Fn.join(",", hostedZone.hostedZoneNameServers!),
});

const stack = new Stack(app, "DevMediasWebDev", { env });
const zoneId = new CfnParameter(stack, "HostedZoneId", {
  allowedPattern: "Z[A-Z0-9]+",
});
const zone = HostedZone.fromHostedZoneAttributes(stack, "DevZone", {
  hostedZoneId: zoneId.valueAsString,
  zoneName: domainName,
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
new ARecord(stack, "WebDns", { zone, target });
new AaaaRecord(stack, "WebIpv6Dns", { zone, target });
new CfnOutput(stack, "BucketName", { value: bucket.bucketName });
new CfnOutput(stack, "DistributionId", { value: distribution.distributionId });
