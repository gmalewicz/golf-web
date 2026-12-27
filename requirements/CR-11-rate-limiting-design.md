---
project_name_version: "Golf Application 3.28.0 (proposed)"
feature_name: "Rate Limiting on DigitalOcean Kubernetes"
author: "Grzegorz Malewicz"
month_year: "December 2026"
status: Draft
---

# Golf Application Design Document

## Document Information

| Field | Value |
|---|---|
| Project | Golf Application 3.28.0 (proposed) |
| Feature | Rate Limiting on DigitalOcean Kubernetes |
| Author | Grzegorz Malewicz |
| Date | December 2026 |
| Status | Draft |

## Design Version Control

| Version | Date | Author | Updates |
|---|---|---|---|
| v0.1 | 2026-12-25 | Grzegorz Malewicz | Initial draft. Prospective mode, based on the evidence in the appendix. Sections 4 to 6 are filled in directly because a complete design was requested. |
| v0.2 | 2026-12-27 | Grzegorz Malewicz | Prospective mode, input: removal of the unused game functionality from `golf-app`. `SendGame` no longer exists, so email limits, the acceptance check and the evidence now cover only tournament and league notifications. No limit values changed. |
| v0.3 | 2026-12-27 | Grzegorz Malewicz | Prospective mode, input: read-only checks of production and the owner's answers to the open questions. Q1 and Q2 are closed. PZG limits are sized for tournaments of up to 1,000 players. Added: social login limit, email counting rule, later email enforcement, safer load balancer rollback. |
| v0.4 | 2026-12-27 | Grzegorz Malewicz | Aligned with CR-10, which later moves TLS to the load balancer. CR-11 is released first; CR-10 keeps PROXY protocol. No change to this release. |

## Executive Summary

The golf application has no working rate limiting: passwords can be guessed without limit, tournament and league owners can send unlimited notification emails, and anyone can use the site as an anonymous proxy to the Polish Golf Association (PZG). This design makes the real client IP available on DigitalOcean, adds request limits in the backend, moves PZG traffic behind login, and teaches the frontend to handle "too many requests" (HTTP 429). It needs no new infrastructure and starts in a log-only mode, so limits can be tuned before they block anyone. The main risk is the load balancer switch: a mismatch between DigitalOcean and Apache makes the site unreachable until it is reverted.

## Key Decisions

| Decision | Choice | Rationale | Status |
|---|---|---|---|
| D1. Client IP source | PROXY protocol on the existing `REGIONAL` load balancer, with the type set explicitly | Keeps the current public IP and DNS. `externalTrafficPolicy: Local` does not preserve the client IP on `REGIONAL` | Approved 2026-12-27 |
| D2. Where limits are enforced | In `golf-app`, with Bucket4j and in-memory storage | Limits need the nickname and user ID, which only the backend knows. One replica needs no shared store | Approved 2026-12-27 |
| D3. PZG traffic | Replace Apache's `/api/` proxy with logged-in backend endpoints | Apache has no request limiter, Ingress NGINX is retired, and DigitalOcean load balancers cannot route by path | Approved 2026-12-27 |
| D4. Login limits | Count failures per IP + nickname and per nickname, plus a cap on all logins per IP | Many players share one club Wi-Fi address, so a strict per-IP limit would block real users | Approved 2026-12-27 |
| D5. Unknown client IP | If the IP is private, skip per-IP limits and log a warning | A misconfigured load balancer must not put every user in one shared limit | Approved 2026-12-27 |
| D6. Rollout | `SHADOW` (log only) first, then `ENFORCE` policy by policy | The limits below are estimates; there is no traffic data yet | Approved 2026-12-27 |
| D7. Captcha limiter | Remove `ReCaptchaAttemptService`; use the `register-ip` policy | One mechanism, bounded memory, correct status code | Approved 2026-12-27 |
| D8. Email counting | `email-user` counts sent notifications, `email-global` counts recipients. Only emails that are really sent count | One notification is one message to all subscribers. Calls that send nothing must not use up the shared limit | Agreed 2026-12-27 |
| D9. Social login | Limit `/oauth2/**` and `/login/oauth2/**` per IP | These paths are public and can create players | Agreed 2026-12-27 |
| D10. PZG limits | Sized for 1,000 players. Outgoing calls wait for a free slot instead of failing at once. PZG paths do not count towards `api-ip` and `api-user` | Adding a multi-round tournament requests one scorecard per player | Agreed 2026-12-27 |
| D11. PZG switch | The new PZG endpoints ignore `pzg.enabled` | That setting controls handicap updates and is `false` in both the chart and `helpers/`. Obeying it would break the cycles and hcp34 pages | Agreed 2026-12-27 |
| D12. Email enforcement | Enforce email limits only after a tournament has run in shadow mode | Notifications are sent mostly around tournaments | Agreed 2026-12-27 |
| D13. Registration gap | Accept that registration has no working limiter between step 1 and step 4 | Captcha still applies, and the old limiter is easy to bypass | Agreed 2026-12-27 |

## Table of Contents

<!-- toc:start -->
- [Introduction](#introduction)
  - [Overview and Scope](#overview-and-scope)
  - [Out of Scope](#out-of-scope)
  - [Future Expansion](#future-expansion)
  - [Definitions, Acronyms, Terminology, and Abbreviations](#definitions-acronyms-terminology-and-abbreviations)
- [Design Overview](#design-overview)
  - [Architecture References](#architecture-references)
  - [Architecture Diagram](#architecture-diagram)
  - [Infrastructure](#infrastructure)
  - [Throughput and Performance](#throughput-and-performance)
  - [Design Strategy and Selection Criteria](#design-strategy-and-selection-criteria)
    - [Client IP on DigitalOcean](#client-ip-on-digitalocean)
    - [Limiting PZG traffic](#limiting-pzg-traffic)
    - [Strategy Selection and Rationale](#strategy-selection-and-rationale)
  - [Design and Implementation Constraints, Dependencies, and Assumptions](#design-and-implementation-constraints-dependencies-and-assumptions)
  - [Features](#features)
- [Technology](#technology)
  - [Tech Stack Standard](#tech-stack-standard)
  - [Reference Architecture](#reference-architecture)
  - [Other Technology Considerations](#other-technology-considerations)
- [Design Detail](#design-detail)
  - [System Diagram](#system-diagram)
    - [Point 1: client IP](#point-1-client-ip)
    - [Point 2: backend limits](#point-2-backend-limits)
    - [Point 3: PZG gateway](#point-3-pzg-gateway)
    - [Point 4: frontend](#point-4-frontend)
  - [Message Flows](#message-flows)
  - [Algorithms](#algorithms)
  - [System Interfaces](#system-interfaces)
  - [Unit Test Description](#unit-test-description)
- [Data Storage](#data-storage)
  - [Definition](#definition)
  - [Storage](#storage)
  - [Persistence](#persistence)
  - [Caching requirements](#caching-requirements)
  - [Capacity planning](#capacity-planning)
- [Telemetry](#telemetry)
- [Security](#security)
  - [Software Security Standard](#software-security-standard)
  - [Data Privacy](#data-privacy)
  - [Security Testing Considerations](#security-testing-considerations)
- [Miscellaneous](#miscellaneous)
  - [Internationalization](#internationalization)
  - [Multi-Site Consideration](#multi-site-consideration)
  - [Other items as Needed](#other-items-as-needed)
    - [Rollout](#rollout)
    - [Rollback order](#rollback-order)
    - [Acceptance checks in production](#acceptance-checks-in-production)
  - [Automation](#automation)
- [Design Review](#design-review)
  - [Attendees](#attendees)
  - [Decisions](#decisions)
  - [Software Capitalization Attestment](#software-capitalization-attestment)
- [Appendix: Verification Evidence](#appendix-verification-evidence)
  - [Current behavior](#current-behavior)
  - [DigitalOcean facts](#digitalocean-facts)
  - [Apache test](#apache-test)
<!-- toc:end -->

# Introduction

## Overview and Scope

The only limiter today blocks an IP after four failed captchas. It reads the client IP from a header that the client controls, so it is easy to bypass. This design covers four points: a trustworthy client IP, backend limits, PZG traffic, and frontend handling of 429.

**In scope**

- Real client IP from the DigitalOcean load balancer to Spring Boot
- Limits for login, social login, registration, token refresh, email, search and general API use; log-only for WebSocket messages
- Authenticated, cached and limited access to PZG data
- Frontend behavior for HTTP 429
- Correcting two misspelled secret keys in the Helm chart

## Out of Scope

- Protection against large network-level attacks (DDoS)
- Enforcing the WebSocket limit, which first needs the frontend to resend scores
- CAPTCHA on login, or multi-factor authentication
- Rotating credentials already committed to Git

## Future Expansion

- **TLS on the load balancer (CR-10, cut-over by 2027-04-12):** Apache then receives plain HTTP. PROXY protocol stays, on a new port 8081, so the limits do not change. The steps are in `CR-10-automatic-tls-certificates-design.md`, decision D7.
- **More than one `golf-app` replica:** limits would apply per replica. Move the buckets to a shared store (Bucket4j supports Redis-compatible stores) before scaling out. The WebSocket broker is also in memory and would need the same review.
- **Distributed login attacks:** many IPs trying many nicknames are only slowed by these limits. A CAPTCHA after repeated failures would be the next step.

## Definitions, Acronyms, Terminology, and Abbreviations

| Term | Definition |
|---|---|
| Bucket / token | A counter that allows a number of requests and refills over time. Each request spends one token |
| DOKS | DigitalOcean Kubernetes, the managed Kubernetes service |
| PROXY protocol | A short header a load balancer sends before the TLS data to pass on the real client IP |
| `REGIONAL` / `REGIONAL_NETWORK` | DigitalOcean's HTTP load balancer and network load balancer types |
| PZG | Polish Golf Association. The backend uses `eagle.polski.golf`; Apache's old proxy uses `eagle2.pzgolf.pl`, another name for the same server |
| Shadow mode | Limits are evaluated and logged, but nothing is blocked |

# Design Overview

## Architecture References

- [Appendix: Verification Evidence](#appendix-verification-evidence) - current behavior, DigitalOcean facts and the Apache test results

## Architecture Diagram

```mermaid
flowchart TB
    client["Browser<br/>real IP 203.0.113.7"]
    lb["DigitalOcean Load Balancer<br/>REGIONAL, TCP 443<br/>PROXY protocol on"]

    subgraph doks["DigitalOcean Kubernetes (DOKS)"]
        web["golf-web (Apache)<br/>8443: PROXY protocol + TLS<br/>removes client-sent forwarding headers"]
        subgraph app["golf-app (Spring Boot, 1 replica)"]
            valve["Tomcat RemoteIpValve<br/>remoteAddr = real client IP"]
            ipf["Per-IP filter"]
            jwt["JWT filter"]
            userf["Per-user filter"]
            ctl["Controllers and services<br/>login and email policies"]
            pzg["PZG gateway<br/>cache + outbound queue"]
        end
        db[("PostgreSQL")]
    end

    ext["eagle.polski.golf"]
    mail["Gmail SMTP"]

    client -->|"TLS"| lb
    lb -->|"PROXY header + TLS"| web
    web -->|"X-Forwarded-For: 203.0.113.7"| valve
    valve --> ipf --> jwt --> userf --> ctl
    ctl --> db
    ctl --> mail
    ctl --> pzg --> ext
    ipf -.->|"429 + Retry-After"| client
```

1. The load balancer forwards encrypted traffic and adds the real client IP in a PROXY header.
2. Apache reads that IP, removes any forwarding headers the client sent, and passes on a clean `X-Forwarded-For`.
3. Tomcat turns the header into the request's remote address.
4. Per-IP limits run before any database access. Per-user limits run after login is verified.
5. PZG requests go through the backend, which caches answers and limits outgoing calls.

## Infrastructure

| Area | Requirement or assumption |
|---|---|
| Health monitoring | Readiness probes stay on Apache port 80 and `/actuator/health`; both are exempt from limits |
| Logging | Apache logs the real client IP (`%a`); the backend logs rejected requests |
| Scaling | One `golf-app` replica. See Future Expansion before adding more |
| Recoverability | Counters are lost on restart and on every release, which resets limits. Accepted |
| Availability | Expect a short interruption when the load balancer is switched |
| Container orchestration | DOKS in production, K3s on WSL2 for development |
| Operating system | No change |
| Database | No change |

## Throughput and Performance

| Measure | Target | Basis |
|---|---|---|
| Added latency per request | Under 1 ms at the 95th percentile | In-memory counters; confirm with a load test |
| Memory for counters | Under 50 MB | Estimate, see Capacity planning |
| Login flood from one IP | Other endpoints stay usable | Load test against the 0.7 CPU limit |
| Adding a multi-round tournament with 1,000 players | About 45 seconds or longer, without a 429 | 1,000 calls: 150 at once, then 20 per second. Depends on how fast PZG answers |

## Design Strategy and Selection Criteria

### Client IP on DigitalOcean

| Option | Benefits | Costs | Result |
|---|---|---|---|
| A. PROXY protocol on `REGIONAL` | Keeps IP, DNS, certificates and TLS in Apache | Load balancer and Apache must agree | **Selected** |
| B. Switch to `REGIONAL_NETWORK` | Real IP without Apache changes | Public preview, no IPv6, and replacing the load balancer may change the public IP | Rejected; production uses `REGIONAL` |
| C. End TLS at the load balancer | Load balancer adds `X-Forwarded-For` | Moves certificates and needs the DNS move of CR-10 first | Not for this release; done later by CR-10, which keeps PROXY protocol |
| D. `externalTrafficPolicy: Local` only | One-line change | Does not work on `REGIONAL` | Rejected |

### Limiting PZG traffic

| Option | Benefits | Costs | Result |
|---|---|---|---|
| A. Backend endpoints | Requires login, limits per user, caches answers | Backend carries the traffic | **Selected** |
| B. New gateway (Traefik or Envoy) | Limits at the edge | New component to run; no knowledge of users | Rejected for one small site |
| C. Compile an Apache module | Keeps the current route | Custom image to maintain; still anonymous | Rejected |

### Strategy Selection and Rationale

**Selected strategy:** A in both cases, with all limits in the backend.

**Rationale:** it closes every gap found, adds one Java library and no new infrastructure, and each step can be released separately and reverted in the order given in [Rollback order](#rollback-order).

## Design and Implementation Constraints, Dependencies, and Assumptions

| Type | Item | Impact or response |
|---|---|---|
| Answered | Q1. Which load balancer type and DOKS version does production use? | `REGIONAL`, PROXY protocol off, DOKS 1.34.5-do.5. Path A applies |
| Answered | Q2. Were the production objects created from `golf-chart` or from `helpers/`? | `helpers/`. The production secret has the same key names as `helpers/golf-app-secret.yml`. Change `helpers/golf-web.yml` and `helpers/golf-app-configmap.yml` for production, and apply them by hand. GitHub Actions deploys only the two Deployments, from `config/deployment.yml` in each application repository |
| Constraint | Production always runs the `latest` image. The pipeline replaces `<IMAGE>` in `config/deployment.yml`, but that placeholder is missing from both files | Rolling back to a version is not possible through the pipeline. Set `image: <IMAGE>` in both files before this release |
| Constraint | Each release deletes the pod before starting the new one, because the node is very small | Every release causes a short outage and resets the counters. Avoid tournament days |
| Constraint | From DOKS 1.33.1-do.0 the default type is `REGIONAL_NETWORK`, and the repository files set no type | Add `do-loadbalancer-type: "REGIONAL"` to `helpers/golf-web.yml` first. Never delete and recreate the Service without it, because the public IP could change |
| Constraint | CR-10 replaces the TLS passthrough later | Its Service must keep PROXY protocol and the `REGIONAL` type. Otherwise the limits per IP address are silently skipped, because Apache drops the `X-Forwarded-For` header of the load balancer |
| Constraint | `helpers/golf-web.yml` also contains the Deployment | Apply only the Service part in step 3 |
| Constraint | Applying a file from `helpers/` overwrites values changed by hand in production, for example `pzg.enabled` | Run `kubectl diff -f <file>` before each apply and copy wanted differences into the file |
| Constraint | The K3s setup uses `golf-chart` | DigitalOcean settings go only into `helpers/`. The chart needs only the secret key fix |
| Constraint | The local `kubectl` is 1.32 and the cluster is 1.34; Kubernetes supports a difference of one version | Update `kubectl` before step 3 |
| Dependency | Removal of the game functionality in `golf-app` | Commit it before the backend work starts |
| Dependency | `com.bucket4j:bucket4j_jdk17-core` 8.23.0 | New library; Guava is already in use |
| Assumption | DOKS pod addresses are in private ranges that Tomcat trusts by default | Check with `kubectl get pods -o wide` |
| Assumption | No pod calls the site through its public address | Such calls would lack the PROXY header and fail |
| Assumption | A tournament has at most 1,000 players | Basis for the PZG limits |
| Assumption | PZG accepts 20 calls per second from one address | Not confirmed. Check in shadow mode or ask PZG |
| Risk | Load balancer and Apache disagree on PROXY protocol, so the site is unreachable | Separate port 8443; switch and revert with one Service change |
| Risk | The node port can be reached from the internet, allowing a forged PROXY header | Test from outside. If it is open, restrict it with a DigitalOcean firewall |
| Risk | An attacker uses up a nickname's failures to block that player's login | Existing sessions keep working; the limit refills continuously |
| Risk | Limits are too strict on tournament days | Shadow mode must cover at least one tournament |
| Risk | PZG blocks the server, because all PZG traffic now comes from one address | `pzg-outbound` caps the rate; lower it if PZG answers with errors |

## Features

| Capability | Outcome | Dependencies |
|---|---|---|
| 1. Real client IP | Limits and logs refer to the actual visitor | None; Q1 and Q2 are answered |
| 2. Backend limits | Guessing, flooding and email abuse are capped | Capability 1 for per-IP policies |
| 3. PZG gateway | No anonymous proxy; fewer calls to PZG | Per-user limits |
| 4. Frontend 429 handling | Users see how long to wait and stay on the page | None; ships before enforcement |

# Technology

## Tech Stack Standard

Reserved for the project owner. Not filled in.

## Reference Architecture

Reserved for the project owner. Not filled in.

## Other Technology Considerations

Spring's default cache in this project has no size limit or expiry, so it is not suitable for counters or PZG answers. Both use bounded Guava caches. Adding Caffeine instead would silently change how the existing `player` cache behaves.

# Design Detail

## System Diagram

The Architecture Diagram shows the full system. The subsections below follow its request path.

### Point 1: client IP

**Load balancer (production only).** One change to `golf-web-lb` turns on PROXY protocol and moves traffic to the new Apache port:

```yaml
metadata:
  name: golf-web-lb
  annotations:
    service.beta.kubernetes.io/do-loadbalancer-type: "REGIONAL"
    service.beta.kubernetes.io/do-loadbalancer-enable-proxy-protocol: "true"
spec:
  type: LoadBalancer
  ports:
    - name: https
      protocol: TCP
      port: 443
      targetPort: 8443
```

The change goes into `helpers/golf-web.yml`. The live Service already has the `REGIONAL` type annotation, but the file does not. Once a version with the annotation has been applied, applying a file without it would remove the setting.

**Apache.** Load `mod_remoteip` and add a second TLS virtual host. Port 443 stays unchanged for `kubectl port-forward` in development, and port 80 for the readiness probe. The TLS settings move to a shared file so both hosts use the same ones.

```apache
Listen *:8443
<VirtualHost *:8443>
    RemoteIPProxyProtocol On
    Include conf/extra/golf-tls.conf
    Include conf/extra/golf-site.conf
</VirtualHost>
```

In `golf-site.conf`, for all hosts:

```apache
RequestHeader unset X-Forwarded-For early
RequestHeader unset X-Forwarded-Host early
RequestHeader unset X-Forwarded-Proto early
RequestHeader unset Forwarded early
```

Apache then adds its own `X-Forwarded-For` and `X-Forwarded-Host`. Access logs use `%a` for the client IP. `Listen *:8443` needs the same certificate check that already guards port 443.

**Spring Boot.** Set `server.forward-headers-strategy: native` explicitly. Spring Boot already does this when it detects Kubernetes, but the limits should not depend on detection. All code uses `request.getRemoteAddr()`, and the custom `getClientIP()` header parsing is removed.

### Point 2: backend limits

| Component | Responsibility |
|---|---|
| `RateLimitProperties` | Policies and modes from `application.yml` |
| `RateLimitService` | Finds the bucket for a policy and key; takes, waits for, refunds or resets tokens |
| `ClientKeyResolver` | Returns the client IP, or none if it is private. Groups IPv6 addresses by /64 |
| `IpRateLimitFilter` | Per-IP policies, before `JwtRequestFilter` and before Spring's OAuth2 login filters |
| `UserRateLimitFilter` | Per-user policies, after `JwtRequestFilter` |
| `RateLimitExceededException` | Turned into a 429 by `ApiExceptionHandler`. That class does not see errors from filters, so the two filters write the same response themselves |

Both filters are created in `WebSecurityConfiguration`, like `CsrfCookieFilter`, so they are not registered twice. Paths are matched exactly, not with `contains()`.

**Initial policies.** All values are starting points to tune in shadow mode.

| Policy | Applies to | Key | Limit |
|---|---|---|---|
| `login-ip` | All `Authenticate` calls | IP | 30 per minute |
| `login-ip-nick` | Failed logins | IP + nickname | 5 per 15 minutes |
| `login-nick` | Failed logins | Nickname | 30 per hour |
| `register-ip` | `AddPlayer` | IP | 20 per hour |
| `oauth-ip` | `/oauth2/**` and `/login/oauth2/**`, counted together | IP | 60 per minute (about 30 logins) |
| `refresh-ip` | `Refresh` | IP | 120 per minute |
| `api-ip` | All other `/rest/**` except `/rest/Pzg*` | IP | 600 per minute |
| `api-user` | All logged-in `/rest/**` except `/rest/Pzg*` | User ID | 300 per minute |
| `search-user` | `SearchForPlayer`, `SearchForCourse` | User ID | 60 per minute |
| `email-user` | Notifications sent through `Tournament/Notification/**` and `League/Notification/**`, counted together | User ID | 5 per hour and 20 per day |
| `email-global` | Recipients of all outgoing email | Whole application | 200 per day |
| `pzg-user` | `/rest/Pzg*` | User ID | 1,200 per 10 minutes |
| `pzg-outbound` | Calls to PZG not answered from cache | Whole application | Burst of 150, then 20 per second. Waits up to 5 seconds, then 429 |
| `ws-user` | WebSocket score messages | User ID | Burst of 20, then 5 per second |

`/actuator/**` is exempt. `AddNotification` and `RemoveNotification` send no email, so `email-user` does not apply to them. `/rest/Pzg*` without a valid login is rejected before any database access. Nicknames are trimmed and lowercased before use as a key.

**Email.** The limits are checked in the notification services, after the owner check and only when there is at least one recipient. Tokens are returned if sending fails. A notification with more recipients than `email-global` allows per day can never be sent, so the limit must stay above the largest subscriber list and below the daily limit of the mail account.

**Social login.** These requests are page loads, not API calls. When `oauth-ip` is exhausted, the filter redirects to the login page with `?error=rateLimited`, the way failed social logins already do, instead of returning a 429.

**WebSocket.** `ws-user` only logs and must stay in `SHADOW` in this release. Each message is a player's score, and the frontend does not resend a rejected one: `syncOnlineScoreCards()` exists but is never called. Enforce this policy only after the client resends unconfirmed scores. The limit check must then run before the receipt is sent, because today the receipt goes out before the score is saved.

```yaml
rate-limit:
  mode: SHADOW          # OFF, SHADOW or ENFORCE
  policies:
    login-ip-nick:
      mode: ENFORCE     # optional override per policy
      limits:
        - capacity: 5
          period: 15m
```

### Point 3: PZG gateway

| New endpoint (login required) | Calls on `eagle.polski.golf` |
|---|---|
| `GET /rest/PzgTournament/{id}` | `get_tournament?id=` |
| `GET /rest/PzgLivescore/{id}?format=&classification=` | `get_livescore?id=&format=&classification=` |
| `GET /rest/PzgScorecard/{playerId}` | `get_scorecard?player_id=` |

- IDs and `classification` must be numbers. `format` must be `stb_netto` or `sp_brutto`. The target host comes only from a new `pzg.publicUrl` setting. It must not be `eagle2.pzgolf.pl`, whose certificate has expired: unlike Apache's proxy, the backend checks certificates.
- Timeouts are 3 seconds. Answers over 1 MB are rejected; check this against the livescore of a large tournament.
- A call that times out or gets a 5xx answer is repeated once after 0.5 seconds, as `PzgHandicapService` already does. Each attempt uses one `pzg-outbound` token. Without this, one failure among 1,000 calls would fail the whole import.
- Each call waits up to 5 seconds for a `pzg-outbound` token. In shadow mode it does not wait and only logs.
- The endpoints ignore `pzg.enabled`, which controls handicap updates only.
- Successful answers are cached for 60 seconds. Errors are not cached.
- PZG errors return 502. If no `pzg-outbound` token is free within 5 seconds, the answer is 429.
- The new paths must not contain `/api`, because `JwtRequestFilter` skips authentication for any path that does.

`CycleHttpService` switches to the new endpoints. The cycles and hcp34 pages load at most 6 scorecards at a time and keep the results in request order. Browsers already limit this to about 6 today, because Apache does not use HTTP/2, but the code must not depend on that. Apache's three `/api/` proxies stay for one release, for browsers with the old version loaded, and are then removed.

### Point 4: frontend

| Situation | Behavior |
|---|---|
| 429 on a `GET`, `Retry-After` of 5 seconds or less | Wait, add up to 1 second of random delay, retry once |
| 429 on any other request, or after the retry | Show a translated message with the waiting time and stay on the page |
| 429 on `/rest/Refresh` | Keep the session and show the message. **Today any refresh failure logs the user out** |
| Login page opened with `?error=rateLimited` | Show a translated "too many attempts" message |

`ErrorInterceptor` must pass on the original 429 error, not a new `Error`, so that `SessionRecoveryInterceptor` can recognize it.

## Message Flows

```mermaid
sequenceDiagram
    participant B as Browser
    participant F as Per-IP filter
    participant C as AccessController
    participant L as RateLimitService
    participant P as PlayerService

    B->>F: POST /rest/Authenticate
    alt login-ip exhausted
        F-->>B: 429 + Retry-After
    else allowed
        F->>C: forward
        C->>L: take 1 token from login-ip-nick and login-nick
        alt either exhausted
            L-->>C: rejected (no token kept)
            C-->>B: 429 + Retry-After (password not checked)
        else allowed
            C->>P: check password
            alt wrong nick or password
                P-->>C: BadCredentialsException
                C-->>B: 401 (tokens stay spent)
            else correct
                P-->>C: player
                C->>L: reset login-ip-nick, refund login-nick
                C-->>B: 200 + cookies
            end
        end
    end
```

A blocked login never reaches the password check, so it costs almost no CPU. Unknown nicknames are counted like known ones, so the response does not reveal whether a nickname exists.

## Algorithms

Tokens are taken **before** the password check and returned after success. Counting only after a failure would let many parallel requests through.

```pseudocode
function login(ip, nick, password) -> player:
    precondition: login-ip has already been checked by the filter
    keys = [("login-nick", nick)]
    if ip is known: keys.add(("login-ip-nick", ip + nick))

    takeAll(keys)
    try:
        player = checkPassword(nick, password)
    on BadCredentials: rethrow              // tokens stay spent
    on any other error: refund(keys); rethrow
    reset("login-ip-nick"); refund("login-nick")
    return player

function takeAll(keys):
    taken = []
    for key in keys:
        result = bucket(key).tryTake(key.tokens)   // 1 unless stated otherwise
        if result.rejected:
            logRejection(key)
            if mode(key) == ENFORCE:
                refund(taken)
                error: RateLimitExceeded(result.waitSeconds) -> 429
        else: taken.add(key)
```

After a successful login, `login-nick` is refunded and not reset. Otherwise each login by the real player would give an attacker a fresh set of guesses.

```pseudocode
function sendNotification(ownerId, recipients, message):
    precondition: caller owns the tournament or league; recipients is not empty
    keys = [("email-user", ownerId, tokens = 1),
            ("email-global", "all", tokens = count(recipients))]
    takeAll(keys)                          // may end with 429; nothing is sent
    try: send(message, recipients)
    on any error: refund(keys); rethrow

function callPzg(url) -> answer:
    repeat at most 2 times:
        if not bucket("pzg-outbound").takeWaiting(1, max = 5 s):
            logRejection("pzg-outbound")
            if mode("pzg-outbound") == ENFORCE: error: RateLimitExceeded -> 429
        answer = get(url, timeout = 3 s)
        if answer is not a timeout or 5xx: return answer
        wait 0.5 s before the second attempt
    error: 502
```

In shadow mode, `takeWaiting` checks for a token but does not wait.

```pseudocode
function resolveClientIp(request) -> ip or none:
    ip = request.remoteAddr
    if ip is private, loopback or 100.64.0.0/10:
        count("ratelimit.ip.unresolved"); warn at most once per minute
        return none                        // per-IP policies are skipped
    return ip is IPv6 ? first 64 bits : ip
```

## System Interfaces

| Interface | Direction | Purpose | Contract or example |
|---|---|---|---|
| Any `/rest/**` endpoint | Inbound | Limit response | `429`, `Retry-After: 42`, body in the existing error format with code `37` |
| `/oauth2/**`, `/login/oauth2/**` | Inbound | Limit response | Redirect to the login page with `?error=rateLimited` |
| PZG gateway | Inbound | PZG data for logged-in users | See Point 3 |
| `eagle.polski.golf` | Outbound | Source of PZG data | JSON passed on unchanged |
| DigitalOcean load balancer | Inbound | Client IP | PROXY protocol version 1 |

Code `37` is the next free error number. The message is added in English and Polish.

## Unit Test Description

- **Limits:** allowed up to the limit, then 429 with the correct `Retry-After`; refill after time passes (with a controlled clock)
- **Login:** success refunds tokens; 20 parallel wrong attempts check at most 5 passwords; one IP failing on one nickname does not block others
- **Email:** no token is used without recipients, for a non-owner, or when sending fails; `email-global` drops by the number of recipients
- **Social login:** the limit applies before Spring's OAuth2 filters and redirects to the login page
- **Client IP:** private address skips per-IP limits; IPv6 grouping; forged `X-Forwarded-For` has no effect
- **Shadow mode:** logs a rejection but lets the request through
- **PZG gateway:** requires login; rejects unknown `format`; second call comes from cache; one upstream failure is retried, two give 502; calls wait for a token and fail after 5 seconds; `pzg.enabled: false` has no effect; PZG calls do not use `api-ip` or `api-user` tokens
- **Frontend:** 429 on refresh does not log out; a `POST` is never retried; a `GET` is retried once; never more than 6 scorecard requests at a time, results in the right order
- **Apache (container test):** repeat the test in the appendix with TLS enabled

# Data Storage

## Definition

Only temporary counters and cached PZG answers. No database change.

```json
{ "policy": "login-ip-nick", "key": "203.0.113.7|golfer", "tokensLeft": 3 }
```

## Storage

One bounded in-memory cache per policy, so filling one cannot push entries out of another.

## Persistence

None. Counters disappear on restart.

## Caching requirements

| Cache | Size limit | Lifetime |
|---|---|---|
| Counters, per policy | 20,000 keys | Policy period after last use |
| PZG answers | 20 MB in total, enough for 1,000 scorecards of up to 20 KB; measure the real size | 60 seconds |

## Capacity planning

| Measure | Estimate | Growth or retention assumption |
|---|---|---|
| Counter memory | About 6 MB per full policy | Assumes 300 bytes per entry; measure it |
| Expected keys in normal use | Hundreds | Small user base; confirm in shadow mode |

# Telemetry

| Signal | Name | Purpose | Important fields or thresholds |
|---|---|---|---|
| Log | `rate_limit_rejected` | Tune limits and spot attacks | Policy, mode, IP, user ID, wait time. Never the nickname or password. At most one line per key per minute |
| Log | `client_ip_unresolved` | Detect a wrong load balancer setup | Any occurrence in production needs action |
| Metric | `ratelimit.rejected` | Trend by policy | Labels: policy and mode only |
| Metric | `ratelimit.ip.unresolved` | Same as the log, for alerts | Above 0 in production |
| Metric | `pzg.requests` | Cache effect and PZG health | Labels: cache hit, success, failure, limited |
| Metric | `pzg.outbound.wait` | Shows whether 20 calls per second is enough | Time spent waiting for a token |

The project has no metrics export today, so logs are the main signal at first. IP addresses are personal data; keep these logs no longer than the existing access logs.

# Security

Reserved for a security reviewer.

## Software Security Standard

Reserved for the reviewer.

## Data Privacy

Reserved for the reviewer.

## Security Testing Considerations

Reserved for the reviewer.

# Miscellaneous

## Internationalization

New texts in English and Polish: backend message `error-37` in both `messages` files, and frontend texts, including the social login message, in `messages.pl.xlf`.

## Multi-Site Consideration

N/A. One region and one cluster.

## Other items as Needed

### Rollout

Each step can be released on its own. Steps 1 to 3 depend on each other, so revert them in reverse order (see [Rollback order](#rollback-order)).

| Step | Change | Check before continuing | Revert |
|---|---|---|---|
| 0 | Commit the game removal; restore the `<IMAGE>` placeholder; add the `REGIONAL` type to `helpers/golf-web.yml`; fix the two secret keys in the chart (K3s only) | The deployed image shows a version; registration and Facebook login work on K3s | Revert the commit |
| 1 | `golf-app`: limits in `SHADOW`, PZG endpoints, `register-ip` replaces the captcha limiter | Normal use; `client_ip_unresolved` is expected at this stage | Revert step 2 first, then the `golf-app` image from before step 1 |
| 2 | `golf-web`: port 8443, header removal, 429 handling, new PZG endpoints | Site works on 443; port 8443 is listening | Revert step 3 first, then the `golf-web` image from before step 2 |
| 3 | Save the live Service (`kubectl get svc golf-web-lb -o yaml`) and remove `resourceVersion`, `uid` and `status` from the copy. Then apply only the new Service from `helpers/golf-web.yml` at a quiet time | Public IP unchanged; Apache logs show your own public IP; a forged header has no effect; no `client_ip_unresolved` | Apply the saved copy. It must contain the `REGIONAL` type |
| 4 | Set `ENFORCE` in `helpers/golf-app-configmap.yml`, apply it and restart the pod: login and registration first; email, social login, PZG and the rest after a tournament has run in shadow mode. `ws-user` stays in `SHADOW` | Rejections look like abuse, not players; one large tournament import works | Set the policy to `SHADOW` |
| 5 | Remove the `/api/` proxies from Apache | `/api/` no longer reaches PZG | Previous image |

Between steps 1 and 3 the per-IP policies are inactive because the client IP is still unknown. Login by nickname and email limits are already evaluated, but only logged. Registration has no working limiter from step 1 until step 4, because step 1 removes the captcha limiter. This is accepted (D13): captcha itself still applies.

### Rollback order

To roll back the frontend or backend image, undo only the steps that are already released, in this order. For the frontend alone, stop after point 3.

1. **Load balancer (step 3):** apply the saved Service. This restores `targetPort: 443` and turns PROXY protocol off. Check that the site works before continuing. The older frontend does not listen on port 8443, so the site would be unreachable without this.
2. **Frontend (step 2):** deploy the `golf-web` image from before step 2. It reads PZG data through Apache's `/api/` proxy, so it works with both the old and the new backend. After step 5, the image just before the current one is not old enough: it still calls `/rest/Pzg*`.
3. **Check:** adding a tournament to a cycle and the hcp34 page work.
4. **Backend (step 1):** deploy the `golf-app` image from before step 1.

If the backend goes first, the frontend calls `/rest/Pzg*` endpoints that no longer exist, and the cycles and hcp34 pages fail. This rollback also brings back the anonymous PZG proxy, so keep it short.

### Acceptance checks in production

1. Six wrong passwords for a test account: the sixth returns 429 with `Retry-After`.
2. The same test with a different forged `X-Forwarded-For` each time gives the same result.
3. After email enforcement is on: as the owner of a test tournament with one subscriber who has an email address, send six notifications within an hour: the first five arrive, the sixth returns 429 and sends no email.
4. `/api/` and the PZG endpoints return no PZG data without login.
5. The node port of `golf-web-lb` cannot be reached from the internet. `kubectl get svc golf-web-lb` shows its number.
6. The largest available multi-round tournament can be added to a cycle without a 429.

## Automation

Tests run in the existing GitHub Actions builds. The only pipeline change is restoring the `<IMAGE>` placeholder in both `config/deployment.yml` files.

# Design Review

## Attendees

To be completed at review.

## Decisions

To be completed at review.

## Software Capitalization Attestment

N/A for this project.

# Appendix: Verification Evidence

Date: 2026-12-25; email finding rechecked on 2026-12-27 after the game functionality was removed; PZG, social login and production findings added on 2026-12-27. Method: reading code and configuration in `golf-web`, `golf-app` and `golf-kubernetes`, DigitalOcean documentation, and one local Apache container test. On 2026-12-27 the owner also ran read-only `doctl` and `kubectl` commands against production; only secret key names were read, not values.

## Current behavior

| Finding | Evidence |
|---|---|
| No rate-limiting library, filter or 429 response in the backend | `golf-app/build.gradle`; `golf-app/.../security/WebSecurityConfiguration.java` |
| Only limiter: 4 failed captchas per IP, until 4 hours after the last failure. In memory, no size limit, returns 400 | `golf-app/.../captcha/ReCaptchaAttemptService.java`, `ApiExceptionHandler.java` |
| That limiter keys on the first `X-Forwarded-For` value, which the client controls | `golf-app/.../captcha/AbstractCaptchaService.java`, `getClientIP()` |
| Login has no attempt limit; passwords use BCrypt with default strength; the pod is limited to 0.7 CPU | `AccessController.java`, `PasswordEncoderConfig.java`, `golf-chart/templates/golf-app.yml` |
| Notifications are the only outgoing email. Only the tournament or league owner can send them, and only to players who subscribed, but without limit. Any logged-in user can create a tournament or league | `processNotifications()` and `addNotification()` in `TournamentService.java` and `LeagueService.java`; `addTournament()`, `addLeague()` |
| Apache forwards `/api/`, `/pl/api/` and `/en-US/api/` to `eagle2.pzgolf.pl` without login or limits | `golf-web/golf-site.conf` |
| The frontend uses three PZG resources: `get_livescore`, `get_tournament`, `get_scorecard` | `golf-web/src/app/cycles/_services/cycleHttp.service.ts` |
| The hcp34 page requests one scorecard per club player, all at once | `golf-web/src/app/hcp34/hcp34.component.ts` |
| Adding a multi-round tournament to a cycle requests one scorecard per player in every HCP category, all at once. One failed request fails the whole action | `golf-web/src/app/cycles/base/cycle-details-versioned-base.ts` |
| Apache does not load an HTTP/2 module, so browsers use about 6 connections at a time | `golf-web/my-httpd.conf` |
| `eagle2.pzgolf.pl` and `eagle.polski.golf` have the same IP address and returned the same data. The certificate of the first has expired, the second is valid until 2027-04-17 | TLS check and test calls on 2026-12-27 |
| Real answer sizes: tournament 6 KB, livescore 36 KB, scorecard 3 KB, far below the 1 MB and 20 KB assumptions | PZG tournament 13286, read through `PzgGatewayService` |
| PZG sometimes fails on the first call and succeeds on the next | Comment on `withRetry()` in `golf-app/.../service/PzgHandicapService.java` |
| `/oauth2/**` is public, and a first social login creates a player. Failures redirect to the login page with `?error=` | `WebSecurityConfiguration.java`, `processOAuthPostLogin()` in `PlayerService.java`, `GolfAuthenticationFailureHandler.java` |
| One notification is one email with all subscribers in BCC | `EmailServiceImpl.java` |
| Scores are sent over WebSocket and never resent; `syncOnlineScoreCards()` has no caller | `golf-web/src/app/scorecard/_helpers/online-round-base.ts`, `scorecardHttp.service.ts` |
| The receipt for a score is sent before the score is saved | `golf-app/.../configuration/WebSocketConfig.java` |
| A failed `/rest/Refresh`, for any reason, logs the user out | `golf-web/src/app/_helpers/session.interceptor.ts` |
| An unknown error status shows a message and redirects to the home page | `golf-web/src/app/_helpers/error.interceptor.ts` |
| Production load balancer: type `REGIONAL`, PROXY protocol not enabled, IPv4 only. `dgng.pl` points to it | `doctl compute load-balancer list`, `kubectl get svc golf-web-lb -o yaml`, DNS lookup |
| The live Service has the annotation `do-loadbalancer-type: REGIONAL`, but the repository files do not | Same command; `golf-chart/templates/golf-web.yml`, `helpers/golf-web.yml` |
| The cluster `golf` runs DOKS 1.34.5-do.5 without automatic upgrades | `doctl kubernetes cluster list` |
| The production secret has `player.emailPwd` and no misspelled keys, which matches `helpers/` and not the chart | Key names from `kubectl get secret golf-app-secret` |
| `golf-chart/values.yaml` has `development: true`; the README describes that setup as K3s on WSL2 | `golf-kubernetes/README.md` |
| In the chart, two secret keys are misspelled and `player.emailPwd` is missing. This affects only K3s | `golf-chart/templates/golf-app-secret.yml`, compared with `helpers/golf-app-secret.yml` |
| Production runs on DOKS: GitHub Actions uses `doctl` with the cluster `golf` and applies only the Deployment | `golf-web/.github/workflows/cicd.yml`, `golf-app/.github/workflows/golf-ci.yml` |
| The pipeline replaces `<IMAGE>` with a versioned image, but the placeholder is missing, so `latest` is deployed | `config/deployment.yml` in `golf-web` and `golf-app` |
| The pipeline deletes the Deployment before applying the new one | Same workflow files |

## DigitalOcean facts

Source: [Configure Advanced Load Balancer Settings](https://docs.digitalocean.com/products/kubernetes/how-to/configure-load-balancers/), last verified by DigitalOcean on 2026-11-06.

- On HTTP (`REGIONAL`) load balancers, `externalTrafficPolicy: Local` does **not** preserve the client IP. PROXY protocol or an HTTP-level `X-Forwarded-For` is required.
- `X-Forwarded-For` is added by the load balancer only for HTTP or HTTP/2 forwarding, not for TCP or TLS passthrough.
- Network (`REGIONAL_NETWORK`) load balancers preserve the client IP natively, do not support PROXY protocol or IPv6, are in public preview, and require `port` and `targetPort` to match.
- The default type is `REGIONAL` before DOKS 1.33.1-do.0 and `REGIONAL_NETWORK` from that version on.
- DigitalOcean load balancers [cannot route by URL or header](https://docs.digitalocean.com/products/networking/load-balancers/details/features/), so they cannot apply limits per path.

Ingress NGINX was [retired in March 2026](https://kubernetes.io/blog/2026/01/29/ingress-nginx-statement/) and receives no security fixes.

## Apache test

Image `httpd:2.4.72-alpine`, the base image of `golf-web`. The image contains `mod_remoteip` and `mod_ratelimit` (a bandwidth limiter), but not `mod_evasive`, `mod_qos` or `mod_security`.

| Case | Request | What the backend received |
|---|---|---|
| Current config | `X-Forwarded-For: 1.2.3.4` from 127.0.0.1 | `X-Forwarded-For: 1.2.3.4, 127.0.0.1` |
| Proposed listener | PROXY header for 203.0.113.7, plus forged `X-Forwarded-For` and `Forwarded` | `X-Forwarded-For: 203.0.113.7`, no `Forwarded` |
| Proposed listener | No PROXY header | Nothing; the connection was refused |

The test used plain HTTP. PROXY protocol combined with TLS, and the DigitalOcean load balancer itself, were not tested.
