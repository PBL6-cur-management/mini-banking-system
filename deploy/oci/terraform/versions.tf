terraform {
  required_version = ">= 1.6.0"

  required_providers {
    oci = {
      source  = "oracle/oci"
      version = "~> 6.20"
    }
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.70"
    }
  }
}

provider "oci" {
  config_file_profile = var.oci_profile
}

provider "aws" {
  region                   = var.aws_region
  shared_credentials_files = [var.aws_credentials_file]
  shared_config_files      = [var.aws_config_file]
  profile                  = var.aws_profile
}
