resource "oci_containerengine_cluster" "minibank" {
  compartment_id     = oci_identity_compartment.minibank.id
  kubernetes_version = var.k8s_version
  name               = "${var.project_name}-oke"
  vcn_id             = oci_core_vcn.minibank.id
  type               = "BASIC_CLUSTER"

  cluster_pod_network_options {
    cni_type = "FLANNEL_OVERLAY"
  }

  endpoint_config {
    is_public_ip_enabled = true
    subnet_id            = oci_core_subnet.k8s_api.id
  }

  options {
    service_lb_subnet_ids = [oci_core_subnet.public_lb.id]

    add_ons {
      is_kubernetes_dashboard_enabled = false
      is_tiller_enabled               = false
    }

    kubernetes_network_config {
      pods_cidr     = "10.244.0.0/16"
      services_cidr = "10.96.0.0/16"
    }
  }
}

# Worker Node Pool 1: App Tier (FD-1)
resource "oci_containerengine_node_pool" "app_pool" {
  cluster_id         = oci_containerengine_cluster.minibank.id
  compartment_id     = oci_identity_compartment.minibank.id
  kubernetes_version = var.k8s_version
  name               = "${var.project_name}-app-pool"
  node_shape         = var.node_shape
  ssh_public_key     = file(var.ssh_public_key_path)

  node_shape_config {
    ocpus         = var.app_ocpus
    memory_in_gbs = var.app_memory_gbs
  }

  node_source_details {
    image_id                = var.node_image_id
    source_type             = "IMAGE"
    boot_volume_size_in_gbs = 50
  }

  node_config_details {
    size = var.node_pool_size
    placement_configs {
      availability_domain = var.availability_domain
      subnet_id           = oci_core_subnet.private_workers.id
      fault_domains       = ["FAULT-DOMAIN-1"]
    }
  }

  initial_node_labels {
    key   = "role"
    value = "app"
  }
}

# Worker Node Pool 2: Data & HA Tier (FD-2)
resource "oci_containerengine_node_pool" "data_pool" {
  cluster_id         = oci_containerengine_cluster.minibank.id
  compartment_id     = oci_identity_compartment.minibank.id
  kubernetes_version = var.k8s_version
  name               = "${var.project_name}-data-pool"
  node_shape         = var.node_shape
  ssh_public_key     = file(var.ssh_public_key_path)

  node_shape_config {
    ocpus         = var.data_ocpus
    memory_in_gbs = var.data_memory_gbs
  }

  node_source_details {
    image_id                = var.node_image_id
    source_type             = "IMAGE"
    boot_volume_size_in_gbs = 50
  }

  node_config_details {
    size = var.node_pool_size
    placement_configs {
      availability_domain = var.availability_domain
      subnet_id           = oci_core_subnet.private_workers.id
      fault_domains       = ["FAULT-DOMAIN-2"]
    }
  }

  initial_node_labels {
    key   = "role"
    value = "data"
  }
}
