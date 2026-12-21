output "compartment_id" {
  value = oci_identity_compartment.minibank.id
}

output "vcn_id" {
  value = oci_core_vcn.minibank.id
}

output "oke_cluster_id" {
  value = oci_containerengine_cluster.minibank.id
}

output "oke_endpoint" {
  value = oci_containerengine_cluster.minibank.endpoints[0].public_endpoint
}

output "ocir_registry_prefix" {
  value = "sin.ocir.io/${data.oci_objectstorage_namespace.ns.namespace}/minibank"
}

output "kubeconfig_command" {
  value = "oci ce cluster create-kubeconfig --cluster-id ${oci_containerengine_cluster.minibank.id} --file $env:USERPROFILE\\.kube\\config-minibank --region ${var.region} --token-version 2.0.0 --kube-endpoint PUBLIC_ENDPOINT"
}

output "dns_records" {
  value = var.ingress_lb_ip != "" ? [
    "https://minibank.${var.domain_root}",
    "https://mq.minibank.${var.domain_root}",
  ] : ["Pending ingress_lb_ip"]
}
