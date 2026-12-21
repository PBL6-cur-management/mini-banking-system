variable "oci_profile" {
  type        = string
  default     = "DEFAULT"
  description = "Profile name inside ~/.oci/config"
}

variable "tenancy_ocid" {
  type        = string
  default     = "ocid1.tenancy.oc1..aaaaaaaas2hozkuahplp7b63t5kl37yya7av3y73ygmxzkqq3ssz3xesupyq"
  description = "Root OCI tenancy OCID"
}

variable "region" {
  type    = string
  default = "ap-singapore-1"
}

variable "availability_domain" {
  type    = string
  default = "zzBK:AP-SINGAPORE-1-AD-1"
}

variable "project_name" {
  type    = string
  default = "minibank"
}

variable "vcn_cidr" {
  type    = string
  default = "10.20.0.0/16"
}

variable "k8s_version" {
  type    = string
  default = "v1.34.10"
}

variable "node_shape" {
  type        = string
  default     = "VM.Standard.E4.Flex"
  description = "Compute shape for OKE worker nodes (VM.Standard.E4.Flex for immediate Singapore capacity, or VM.Standard.A1.Flex for ARM64 Always Free)"
}

variable "node_pool_size" {
  type        = number
  default     = 1
  description = "Nodes per pool (set to 0 after demo to pause PAYG compute charges)"
}

variable "app_ocpus" {
  type    = number
  default = 1
}

variable "app_memory_gbs" {
  type    = number
  default = 8
}

variable "data_ocpus" {
  type    = number
  default = 1
}

variable "data_memory_gbs" {
  type    = number
  default = 8
}

variable "node_image_id" {
  type        = string
  default     = "ocid1.image.oc1.ap-singapore-1.aaaaaaaafrky5vsxiwyxggzsg2e7r3y3zrjf2hw2yeyxk2c3pjastosgyddq"
  description = "Oracle-Linux-8.10-2026.11.20-0-OKE-1.34.10-2322 (x86_64)"
}

variable "ssh_public_key_path" {
  type    = string
  default = "C:/Users/Admin/.ssh/dell_ed25519.pub"
}

variable "aws_region" {
  type    = string
  default = "ap-southeast-1"
}

variable "aws_profile" {
  type    = string
  default = "leighk"
}

variable "aws_credentials_file" {
  type    = string
  default = "C:/Users/Admin/.aws/credentials"
}

variable "aws_config_file" {
  type    = string
  default = "C:/Users/Admin/.aws/config"
}

variable "route53_zone_id" {
  type    = string
  default = "Z077325317347BX5JHEX8"
}

variable "domain_root" {
  type    = string
  default = "oguri-lab.io.vn"
}

variable "ingress_lb_ip" {
  type        = string
  default     = ""
  description = "Public IP of OCI Network Load Balancer provisioned by ingress-nginx; set after ingress installation to create Route53 A records."
}
