resource "oci_identity_compartment" "minibank" {
  compartment_id = var.tenancy_ocid
  name           = var.project_name
  description    = "Dedicated compartment for MiniBank SOA Microservices (isolated from ctdt-demo)"
  enable_delete  = true
}

data "oci_objectstorage_namespace" "ns" {
  compartment_id = var.tenancy_ocid
}

locals {
  ocir_repos = toset([
    "minibank/web",
    "minibank/api-gateway",
    "minibank/identity-service",
    "minibank/account-service",
    "minibank/transaction-service",
    "minibank/payment-service",
    "minibank/report-service",
  ])
}

resource "oci_artifacts_container_repository" "services" {
  for_each       = local.ocir_repos
  compartment_id = oci_identity_compartment.minibank.id
  display_name   = each.value
  is_public      = false
}
