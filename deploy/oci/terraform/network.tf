data "oci_core_services" "all_oci_services" {
  filter {
    name   = "name"
    values = ["All .* Services In Oracle Services Network"]
    regex  = true
  }
}

resource "oci_core_vcn" "minibank" {
  compartment_id = oci_identity_compartment.minibank.id
  cidr_blocks    = [var.vcn_cidr]
  display_name   = "${var.project_name}-vcn"
  dns_label      = "minibankvcn"
}

resource "oci_core_internet_gateway" "igw" {
  compartment_id = oci_identity_compartment.minibank.id
  vcn_id         = oci_core_vcn.minibank.id
  display_name   = "${var.project_name}-igw"
  enabled        = true
}

resource "oci_core_nat_gateway" "nat" {
  compartment_id = oci_identity_compartment.minibank.id
  vcn_id         = oci_core_vcn.minibank.id
  display_name   = "${var.project_name}-nat"
}

resource "oci_core_service_gateway" "sgw" {
  compartment_id = oci_identity_compartment.minibank.id
  vcn_id         = oci_core_vcn.minibank.id
  display_name   = "${var.project_name}-sgw"

  services {
    service_id = data.oci_core_services.all_oci_services.services[0].id
  }
}

resource "oci_core_route_table" "public" {
  compartment_id = oci_identity_compartment.minibank.id
  vcn_id         = oci_core_vcn.minibank.id
  display_name   = "${var.project_name}-rt-public"

  route_rules {
    destination       = "0.0.0.0/0"
    destination_type  = "CIDR_BLOCK"
    network_entity_id = oci_core_internet_gateway.igw.id
  }
}

resource "oci_core_route_table" "private" {
  compartment_id = oci_identity_compartment.minibank.id
  vcn_id         = oci_core_vcn.minibank.id
  display_name   = "${var.project_name}-rt-private"

  route_rules {
    destination       = "0.0.0.0/0"
    destination_type  = "CIDR_BLOCK"
    network_entity_id = oci_core_nat_gateway.nat.id
  }

  route_rules {
    destination       = data.oci_core_services.all_oci_services.services[0].cidr_block
    destination_type  = "SERVICE_CIDR_BLOCK"
    network_entity_id = oci_core_service_gateway.sgw.id
  }
}

# Security List: OKE Kubernetes API Endpoint (10.20.0.0/28)
resource "oci_core_security_list" "k8s_api" {
  compartment_id = oci_identity_compartment.minibank.id
  vcn_id         = oci_core_vcn.minibank.id
  display_name   = "${var.project_name}-sl-k8s-api"

  ingress_security_rules {
    protocol    = "6"
    source      = "0.0.0.0/0"
    description = "Kubernetes API access for kubectl management"
    tcp_options {
      min = 6443
      max = 6443
    }
  }

  ingress_security_rules {
    protocol    = "6"
    source      = "10.20.10.0/24"
    description = "Worker nodes to Kubernetes API"
    tcp_options {
      min = 6443
      max = 6443
    }
  }

  ingress_security_rules {
    protocol    = "6"
    source      = "10.20.10.0/24"
    description = "Worker nodes to OKE control plane"
    tcp_options {
      min = 12250
      max = 12250
    }
  }

  ingress_security_rules {
    protocol    = "1"
    source      = "10.20.10.0/24"
    description = "Path MTU Discovery"
    icmp_options {
      type = 3
      code = 4
    }
  }

  egress_security_rules {
    protocol         = "6"
    destination      = data.oci_core_services.all_oci_services.services[0].cidr_block
    destination_type = "SERVICE_CIDR_BLOCK"
    description      = "Control plane to OCI Services Network"
    tcp_options {
      min = 443
      max = 443
    }
  }

  egress_security_rules {
    protocol    = "6"
    destination = "10.20.10.0/24"
    description = "Control plane to worker nodes"
  }

  egress_security_rules {
    protocol    = "1"
    destination = "10.20.10.0/24"
    description = "Path MTU Discovery to workers"
    icmp_options {
      type = 3
      code = 4
    }
  }
}

# Security List: Public Load Balancer Subnet (10.20.1.0/24)
resource "oci_core_security_list" "public_lb" {
  compartment_id = oci_identity_compartment.minibank.id
  vcn_id         = oci_core_vcn.minibank.id
  display_name   = "${var.project_name}-sl-public-lb"

  ingress_security_rules {
    protocol    = "6"
    source      = "0.0.0.0/0"
    description = "HTTP (ACME challenge & HTTPS redirect)"
    tcp_options {
      min = 80
      max = 80
    }
  }

  ingress_security_rules {
    protocol    = "6"
    source      = "0.0.0.0/0"
    description = "HTTPS traffic"
    tcp_options {
      min = 443
      max = 443
    }
  }

  egress_security_rules {
    protocol    = "6"
    destination = "10.20.10.0/24"
    description = "NLB forwarding and healthchecks to worker NodePorts"
  }
}

# Security List: Private Worker Nodes Subnet (10.20.10.0/24)
resource "oci_core_security_list" "private_workers" {
  compartment_id = oci_identity_compartment.minibank.id
  vcn_id         = oci_core_vcn.minibank.id
  display_name   = "${var.project_name}-sl-private-workers"

  ingress_security_rules {
    protocol    = "all"
    source      = "10.20.10.0/24"
    description = "Intra-cluster node/pod communication and Flannel overlay"
  }

  ingress_security_rules {
    protocol    = "6"
    source      = "10.20.0.0/28"
    description = "OKE API server to worker kubelet/webhooks"
  }

  ingress_security_rules {
    protocol    = "6"
    source      = "10.20.1.0/24"
    description = "OCI NLB health checks to kube-proxy & NodePorts"
    tcp_options {
      min = 10256
      max = 10256
    }
  }

  ingress_security_rules {
    protocol    = "6"
    source      = "10.20.1.0/24"
    description = "OCI NLB to NodePorts"
    tcp_options {
      min = 30000
      max = 32767
    }
  }

  # OCI Network Load Balancer preserves original client source IP at L4; allow fixed Ingress NodePorts only.
  ingress_security_rules {
    protocol    = "6"
    source      = "0.0.0.0/0"
    description = "NLB L4 preserved client IP to NGINX Ingress HTTP NodePort 30080"
    tcp_options {
      min = 30080
      max = 30080
    }
  }

  ingress_security_rules {
    protocol    = "6"
    source      = "0.0.0.0/0"
    description = "NLB L4 preserved client IP to NGINX Ingress HTTPS NodePort 30443"
    tcp_options {
      min = 30443
      max = 30443
    }
  }

  ingress_security_rules {
    protocol    = "1"
    source      = "0.0.0.0/0"
    description = "Path MTU Discovery"
    icmp_options {
      type = 3
      code = 4
    }
  }

  egress_security_rules {
    protocol    = "all"
    destination = "10.20.10.0/24"
    description = "Intra-cluster node/pod egress"
  }

  egress_security_rules {
    protocol    = "6"
    destination = "10.20.0.0/28"
    description = "Workers to OKE API endpoint"
    tcp_options {
      min = 6443
      max = 6443
    }
  }

  egress_security_rules {
    protocol    = "6"
    destination = "10.20.0.0/28"
    description = "Workers to OKE control plane"
    tcp_options {
      min = 12250
      max = 12250
    }
  }

  egress_security_rules {
    protocol         = "6"
    destination      = data.oci_core_services.all_oci_services.services[0].cidr_block
    destination_type = "SERVICE_CIDR_BLOCK"
    description      = "Workers to OCIR & OCI Services Network via Service Gateway"
  }

  egress_security_rules {
    protocol    = "all"
    destination = "0.0.0.0/0"
    description = "Workers outbound via NAT Gateway (Docker Hub, Let's Encrypt)"
  }
}

resource "oci_core_subnet" "k8s_api" {
  compartment_id             = oci_identity_compartment.minibank.id
  vcn_id                     = oci_core_vcn.minibank.id
  cidr_block                 = "10.20.0.0/28"
  display_name               = "${var.project_name}-subnet-k8s-api"
  dns_label                  = "k8sapi"
  prohibit_public_ip_on_vnic = false
  route_table_id             = oci_core_route_table.public.id
  security_list_ids          = [oci_core_security_list.k8s_api.id]
}

resource "oci_core_subnet" "public_lb" {
  compartment_id             = oci_identity_compartment.minibank.id
  vcn_id                     = oci_core_vcn.minibank.id
  cidr_block                 = "10.20.1.0/24"
  display_name               = "${var.project_name}-subnet-public-lb"
  dns_label                  = "publiclb"
  prohibit_public_ip_on_vnic = false
  route_table_id             = oci_core_route_table.public.id
  security_list_ids          = [oci_core_security_list.public_lb.id]
}

resource "oci_core_subnet" "private_workers" {
  compartment_id             = oci_identity_compartment.minibank.id
  vcn_id                     = oci_core_vcn.minibank.id
  cidr_block                 = "10.20.10.0/24"
  display_name               = "${var.project_name}-subnet-private-workers"
  dns_label                  = "workers"
  prohibit_public_ip_on_vnic = true
  route_table_id             = oci_core_route_table.private.id
  security_list_ids          = [oci_core_security_list.private_workers.id]
}
