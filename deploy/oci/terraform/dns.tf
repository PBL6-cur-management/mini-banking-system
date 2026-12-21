resource "aws_route53_record" "minibank" {
  count   = var.ingress_lb_ip != "" ? 1 : 0
  zone_id = var.route53_zone_id
  name    = "minibank.${var.domain_root}"
  type    = "A"
  ttl     = 60
  records = [var.ingress_lb_ip]
}

resource "aws_route53_record" "rabbitmq_ui" {
  count   = var.ingress_lb_ip != "" ? 1 : 0
  zone_id = var.route53_zone_id
  name    = "mq.minibank.${var.domain_root}"
  type    = "A"
  ttl     = 60
  records = [var.ingress_lb_ip]
}
