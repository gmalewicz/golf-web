# CR-10 - Automatic renewal of the domain TLS certificate (DigitalOcean Kubernetes) - design

TLS for `dgng.pl` and `www.dgng.pl` is terminated by the **DigitalOcean Load Balancer** with a **DigitalOcean managed Let's Encrypt certificate**, which DigitalOcean issues and renews by itself. Apache in the `golf-web` pod no longer handles certificates and serves plain HTTP behind the load balancer, on port 8081, which accepts the PROXY protocol (D7). Port 80 stays for the readiness probe. Paths are relative to the `golf-web` repository unless stated otherwise.

## 1. Decisions

| # | Decision |
|---|----------|
| D1 | TLS is terminated on the DigitalOcean Load Balancer (`golf-web-lb`). No cert-manager, no ingress controller, no extra pods, no API token in the cluster. |
| D2 | The certificate is a DigitalOcean managed **Let's Encrypt** certificate (free, auto-renewed) named `golf-web`, for `dgng.pl` and `www.dgng.pl`. The Service refers to it by **name** (`do-loadbalancer-certificate-name`); the ID changes on every renewal, the name does not. |
| D3 | The DNS zone of `dgng.pl` moves from kru.pl to **DigitalOcean DNS** (name servers changed at the registrar). A managed Let's Encrypt certificate requires the domain to use DigitalOcean name servers. |
| D4 | HTTP -> HTTPS redirect is done by the load balancer (`do-loadbalancer-redirect-http-to-https`). This opens port 80 on the load balancer only; the redirected requests never reach the pod. *To be confirmed (open question 1).* |
| D5 | Production is deployed only by GitHub Actions (`.github/workflows/cicd.yml` applies `config/deployment.yml`). Argo CD is not used in production; it only syncs the `golf-kubernetes` chart to the local cluster. The local K3s environment (`golf-kubernetes` Helm chart, `development: true`, `https://localhost:8900`) keeps terminating TLS in Apache with its own certificate files, so the image must support both modes (section 5.2). |
| D6 | **The existing certificate stays in use as long as it is valid.** It is a RapidSSL (DigiCert) certificate for `dgng.pl` and `www.dgng.pl`, valid until **2027-05-03** (read from the live server on 2026-12-20). Everything that does not change what the users see (DNS migration, the Apache image, the DO certificate) is done earlier; only the Service cut-over (5.1) is postponed, and it must happen **no later than 2027-04-12** (3 weeks before expiry, a margin for DNS or DigitalOcean problems). Until then TLS is terminated in Apache exactly as today. |
| D7 | **The real client IP keeps arriving through the PROXY protocol, as introduced by CR-11.** CR-11 is released first and its limits per IP address depend on that IP. At the cut-over the load balancer therefore forwards to a new plain HTTP port **8081** with PROXY protocol, not to port 80, and the `REGIONAL` type is set explicitly. Trusting the `X-Forwarded-For` header of the load balancer instead was rejected: Apache drops this header on purpose, because a client can forge it. Added on 2026-12-27. |

Costs: DO DNS, the managed certificate and the redirect are free; the load balancer already exists; the 1 GB block volume of `golf-web-pvc` is removed at the end (small saving). No node capacity is needed.

## 2. Current state

* `config/deployment.yml`: Deployment `golf-web` (httpd, 100Mi/100m) mounts PVC `golf-web-pvc` (`do-block-storage`) at `/cert` (env `CERT=/cert`). Service `golf-web-lb` (`LoadBalancer`) passes TCP 443 straight to the pod; it is not in this file (and so not applied by CI), its manifest is only in the `golf-kubernetes` repository.
* `httpd-ssl.conf` (`<VirtualHost *:443>`, `ServerName dgng.pl`) reads `${CERT}/certificate.crt`, `private.key` and `ca_bundle.crt`. The files are supplied by hand, nothing renews them and Apache reads them only at start.
* `my-httpd.conf` includes `httpd-ssl.conf` and has its **own** inline proxy / rewrite block on port 80 that is **not equivalent** to the one of the 443 virtual host:

| Rule | 443 vhost (`httpd-ssl.conf`) | Port 80 (`my-httpd.conf`) |
|------|------------------------------|---------------------------|
| Proxy `/oauth2/`, `/login/oauth2/` (not language prefixed; Google/Facebook redirect URIs are `https://dgng.pl/login/oauth2/code/...`) | yes | **no** |
| "Existing path" conditions for `/rest/`, `/oauth2/`, `/login/oauth2/`, `/api/` | yes | only the language prefixed ones |
| Fallback of an unknown URL | `/en-US/index.html` | `/index.html` |
| `/` | `/en-US/index.html` | `/en-US/index.html` (only when `%{HTTPS} off`) |

  Therefore the port 80 server cannot simply be exposed as it is; the 443 rules are the ones that production relies on.
* The backend does not depend on Apache seeing HTTPS: cookies are set `secure(true)` explicitly (`AccessController`, `WebSecurityConfiguration`), OAuth redirect URIs are fixed `https://dgng.pl/...` and Apache -> backend is already plain `http://golf-app-service:8080`.
* Since CR-11 the backend takes the client IP from `request.getRemoteAddr()`, which Tomcat sets from the `X-Forwarded-For` header added by Apache. Apache knows the IP from the PROXY protocol header of the load balancer (port 8443) and removes every forwarding header it receives (`golf-site.conf`).

## 3. Target architecture

```mermaid
flowchart LR
    U[Browser] -->|HTTPS 443, HTTP 80 redirected| LB[DO Load Balancer golf-web-lb, TLS terminated]
    CERT[(DO managed Let's Encrypt certificate golf-web)] --> LB
    DNS[DO DNS zone dgng.pl] -. validates and renews .-> CERT
    LB -->|PROXY header + HTTP to pod port 8081| APACHE[golf-web pod, Apache :8081]
    APACHE -->|HTTP 8080| APP[golf-app]
```

DigitalOcean validates the domain through its own DNS zone, issues the certificate and renews it before expiry. When it renews, it creates a new certificate ID and DOKS updates the load balancer; because the Service uses the certificate **name**, nothing has to be changed. The pod is not restarted and never sees the certificate.

## 4. DNS migration (kru.pl -> DigitalOcean DNS)

1. In the DigitalOcean control panel add the domain `dgng.pl` (Networking -> Domains) in the **same account/team as the cluster**.
2. Recreate **every** record that exists at kru.pl: A for `dgng.pl` and `www` (the load balancer IP; it does not change, see 5.1), and any MX, SPF/DKIM/DMARC TXT and other sub-domains. Export or screenshot the kru.pl zone first and compare it record by record.
3. Check DNSSEC: if it is enabled for `dgng.pl`, disable it at the registrar before the change (DO DNS does not sign zones).
4. A day earlier lower the TTL of the kru.pl records (for example 300 s).
5. Change the name servers at the registrar to `ns1.digitalocean.com`, `ns2.digitalocean.com`, `ns3.digitalocean.com`.
6. Verify: `nslookup dgng.pl ns1.digitalocean.com` and, after propagation, `nslookup -type=NS dgng.pl`.

Only the DNS hosting moves; the registration and renewal of the domain stay with the registrar.

## 5. Changes

### 5.1 Certificate and Service (production)

Create the certificate once, **after** the name servers point to DigitalOcean (phase 1 of section 6; it stays unused until the cut-over):

```console
doctl compute certificate create --type lets_encrypt --name golf-web --dns-names dgng.pl,www.dgng.pl
doctl compute certificate list
```

New definition of `Service golf-web-lb` (added to `config/deployment.yml` at the cut-over, see 5.3):

```yaml
apiVersion: v1
kind: Service
metadata:
  name: golf-web-lb
  annotations:
    service.beta.kubernetes.io/do-loadbalancer-type: "REGIONAL"
    service.beta.kubernetes.io/do-loadbalancer-enable-proxy-protocol: "true"
    service.beta.kubernetes.io/do-loadbalancer-protocol: "http"
    service.beta.kubernetes.io/do-loadbalancer-tls-ports: "443"
    service.beta.kubernetes.io/do-loadbalancer-certificate-name: "golf-web"
    service.beta.kubernetes.io/do-loadbalancer-redirect-http-to-https: "true"
spec:
  selector:
    app: golf-web
  type: LoadBalancer
  ports:
  - name: http
    protocol: TCP
    port: 80
    targetPort: 8081
  - name: https
    protocol: TCP
    port: 443
    targetPort: 8081
```

Both load balancer ports forward to Apache port 8081; the load balancer decrypts 443. Applying this to the existing Service reconfigures the **same** load balancer in place, so its IP (and the DNS A records) do not change. `do-loadbalancer-certificate-name` needs DOKS 1.26 or newer (the cluster runs 1.34.5). The certificate must be in the same DO account as the cluster.

Two annotations need special care:

* `do-loadbalancer-type: "REGIONAL"` must stay. The default of the cluster version is `REGIONAL_NETWORK`, which supports neither TLS termination nor PROXY protocol, and changing the type could change the public IP.
* `do-loadbalancer-enable-backend-keepalive` must **not** be set. The PROXY header is sent once per connection, so a connection reused for several clients would give all of them the IP of the first one. It is off by default.

### 5.2 Apache image (`golf-web` repository)

* Extract the application rules (all `ProxyPass` / `ProxyPassReverse`, `RewriteEngine` and the rewrite rules) of the **443 vhost** into one shared file, for example `golf-site.conf`, and `Include` it from both a new `<VirtualHost *:80>` (plain HTTP, used in production) and the `<VirtualHost *:443>` (SSL, used by the local environment). The inline block in `my-httpd.conf` is removed, so port 80 gets the same rules as 443 today (the oauth2 / login paths, `/en-US/index.html` fallback). The shared file removes today's duplication, which is how the two blocks diverged.
* Make the SSL part conditional so that production (no `/cert` mounted) still starts: wrap `Listen *:443` and the 443 vhost in `<IfFile "${CERT}/certificate.crt"> ... </IfFile>` (Apache 2.4.34+; the image is `httpd:2.4.72`). Without certificate files only port 80 is served; with them (local K3s) both ports are served, as now. `SSLCertificateChainFile` stays for the local files.
* **For the cut-over (D7):** add a plain HTTP port with PROXY protocol to `my-httpd.conf`, outside the certificate condition, and `8081` to `EXPOSE` in the `Dockerfile` and to `config/deployment.yml`:

```apache
Listen *:8081
<VirtualHost *:8081>
    ServerName dgng.pl
    RemoteIPProxyProtocol On
    Include conf/extra/golf-site.conf
</VirtualHost>
```

  `golf-site.conf` does not change. Tested on 2026-12-27 with `httpd:2.4.72-alpine` without certificate files: with a PROXY header the backend receives only the real client IP, also when `X-Forwarded-For` is forged; without the header the connection is refused.
* `Dockerfile` in Release 1: `EXPOSE 80 443` stays; no other change. `ProxyRequests On` (open forward proxy) is not needed for a reverse proxy and should be `Off` when the shared file is created; the application rules only use `ProxyPass`.
* The `RewriteCond %{HTTPS} off` on `/` is dropped in the shared file (it was commented out in the 443 vhost).

### 5.3 Deployment

* Release 1 keeps the PVC mount (`/cert`) so the old TLS path still works during the migration. Release 2 (after the cut-over is verified) removes the `volumeMounts` / `volumes` entry, and `golf-web-pvc` is deleted afterwards; the `CERT` variable in `golf-web-configmap` can stay (the `IfFile` condition is then false).
* **The Service change must not ship with Release 1.** CI applies the whole `config/deployment.yml` on every tagged release, so a new Service merged into it would cut over to the DO certificate at the next release, while the existing certificate is still valid (D6). Today the file contains only the Deployment, so releases do not touch the Service. The new definition (5.1) is added to `deployment.yml` only at the cut-over. Before that, save the live Service of CR-11 (TLS passthrough to port 8443 with PROXY protocol) for the rollback: `kubectl get svc golf-web-lb -o yaml`, without `resourceVersion`, `uid` and `status`. Make the same change in `helpers/golf-web.yml` of `golf-kubernetes`, so that the two files do not contradict each other.
* Add a `readinessProbe` (TCP or HTTP GET `/` on port 80) so the load balancer sends traffic only to a ready pod.
* The CI step `kubectl delete deployment golf-web` ("node is very small") was needed because of the ReadWriteOnce volume and the small node. Once the PVC is gone the rollout may use the default `RollingUpdate` if the node has room for a second 100Mi pod, otherwise leave the step (decision of the owner, not required for this CR).
* `golf-kubernetes`: only the same `readinessProbe` (`golf-chart/templates/golf-web.yml` and `helpers/golf-web.yml`); the local environment keeps the hostPath certificate files, which activates the SSL vhost through the `IfFile` condition.

## 6. Migration / rollout plan

The existing certificate keeps serving until the cut-over (D6, valid until 2027-05-03). The plan has three phases; phases 1 and 2 are invisible to the users.

**Phase 1 - preparation (any time now; nothing changes for the users)**

1. **DNS** (section 4). Wait until `dgng.pl` resolves through DigitalOcean name servers with all the records. The certificate is not affected by a DNS change; the A records still point to the same load balancer.
2. **Certificate:** `doctl compute certificate create ...` (section 5.1); wait until its state is `verified` (`doctl compute certificate list`). It is created now only to prove that DigitalOcean can validate the domain; it is not attached to anything yet.
3. **Release 1:** build and deploy the new image with both virtual hosts. The Deployment still mounts the PVC with the existing certificate and the Service is unchanged (TCP 443 passthrough), so Apache keeps terminating TLS with the existing certificate exactly as today. Verify the new port 80 rules inside the cluster: `kubectl port-forward deploy/golf-web 8080:80`, then check `/`, a deep link refresh (for example `/en-US/tournaments`), a REST call, the Google / Facebook login redirect (`/login/oauth2/code/...`) and the websocket. Do not touch the files on `golf-web-pvc`.

**Phase 2 - waiting (until the cut-over date)**

4. Calendar entries: a reminder for the cut-over about 2027-04-01 and the hard deadline **2027-04-12**. Until then the live certificate is checked with `openssl s_client -connect dgng.pl:443 -servername dgng.pl | openssl x509 -noout -enddate`.

**Phase 3 - cut-over (before 2027-04-12)**

5. **Release before the cut-over:** deploy an image with port 8081 (section 5.2) and check that Apache listens on it: `kubectl exec deploy/golf-web -- netstat -ltn`. Without it the site is unreachable after the next step.
6. **Cut-over:** apply the new Service (section 5.1). The load balancer is updated in place (a few minutes; watch `kubectl get svc golf-web-lb` and the load balancer state in the DO panel). Do it outside peak hours.
7. **Verify:** `openssl s_client -connect dgng.pl:443 -servername dgng.pl` and the same for `www.dgng.pl` show a Let's Encrypt certificate; `http://dgng.pl` redirects to `https://dgng.pl`; login (including OAuth), websocket and captcha work. The Apache log shows your own public IP and the `golf-app` log has no `client_ip_unresolved`.
8. **Release 2 (cleanup):** remove the PVC mount and delete `golf-web-pvc` (with the old certificate files) after about one renewal cycle of the new certificate, or when confident.

**Rollback** (before the cleanup release): re-apply the saved CR-11 Service (TCP passthrough 443 to port 8443 with PROXY protocol). The pod still has the PVC with the old certificate, so the previous behaviour returns immediately, as long as the old certificate is valid (until 2027-05-03). DNS can stay at DigitalOcean.

If the cut-over is not done by the deadline, the only path left is to obtain a new manual certificate, so the deadline in D6 is a hard one.

## 7. Renewal and operations

* DigitalOcean renews the Let's Encrypt certificate automatically; nothing runs in the cluster and no pod restarts. The Service keeps working because it refers to the certificate name (the ID changes on every renewal and DOKS updates the load balancer by itself).
* Do **not** delete or rename the `golf-web` certificate in the DO account, and do not move the domain away from DigitalOcean name servers, otherwise renewal stops. Keep the name servers at DO as long as the certificate is used.
* Add an external uptime / certificate-expiry check of `https://dgng.pl` (any free uptime monitor with a TLS expiry alert); do not rely on Let's Encrypt reminder e-mails.
* Useful commands: `doctl compute certificate list`, `doctl compute load-balancer list`, `kubectl describe svc golf-web-lb`.

## 8. Risks

| Risk | Mitigation |
|------|-----------|
| Port 80 rules differ from the 443 rules (oauth2 paths, fallback page) | Shared include for both virtual hosts, verified through port-forward before the cut-over (step 3). |
| Mistake in the DNS migration (missing record, mail, DNSSEC) | Compare the zones record by record, lower the TTL beforehand, change name servers outside peak hours; kru.pl keeps the old zone as a reference until the migration is confirmed. |
| Certificate creation fails until DigitalOcean is authoritative for the domain | Create it only after the name servers are switched and visible (step 2). |
| Certificate name annotation not supported (DOKS older than 1.26) | Check `doctl kubernetes cluster get golf`; use `do-loadbalancer-certificate-id` as a fallback (DOKS updates the annotations of its own cluster on renewal). |
| The real client IP is lost, so the limits per IP address of CR-11 are silently skipped | PROXY protocol stays on and the load balancer uses port 8081 (D7); check the logs after the cut-over (step 7). |
| PROXY protocol together with TLS termination does not work as documented on the real load balancer | It is a setting of the whole `REGIONAL` load balancer in the DigitalOcean documentation, but was not tested there. Rollback by re-applying the CR-11 Service. |
| Short interruption while the load balancer is reconfigured | Do it outside peak hours; rollback by re-applying the old Service. |
| `www.dgng.pl` | Covered by the certificate and served by the same Apache (no redirect to the apex is configured). |

## 9. Acceptance criteria

* `https://dgng.pl` and `https://www.dgng.pl` present a valid Let's Encrypt certificate that is renewed without any manual action or pod restart.
* `http://dgng.pl` redirects to `https://dgng.pl`.
* Login (including Google / Facebook), REST, websocket and deep-link refresh work through port 8081 of Apache exactly as before.
* The backend still sees the real client IP: six wrong passwords for one nickname are blocked, also with a forged `X-Forwarded-For` (CR-11, once the login limits are enforced).
* The pod and the cluster no longer hold any certificate material; `golf-web-pvc` is deleted.
* The local K3s environment still serves `https://localhost:8900`.
* DNS records (site and mail) at DigitalOcean DNS match the former kru.pl zone.

## 10. Open questions

1. Is it acceptable that the load balancer listens on port 80 for the HTTP -> HTTPS redirect (D4)? If not, drop the redirect annotation and the port 80 entry of the Service.
2. Which records exist in the kru.pl zone (mail, other sub-domains) and is DNSSEC enabled? An export or screenshot is needed for step 4.2.
3. ~~What is the DOKS version of the cluster (`do-loadbalancer-certificate-name` needs 1.26 or newer)?~~ Answered on 2026-12-27: 1.34.5-do.5.
4. Should the node-size workaround `kubectl delete deployment` stay after the PVC is removed (section 5.3)?
