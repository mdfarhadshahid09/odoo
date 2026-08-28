# Odoo

A fork of the official **Odoo** open-source ERP/business-apps framework (`master` branch), used as the base platform for Odoo development and deployment work.

## 📖 About

Odoo is a suite of web-based, open-source business applications covering CRM, Website Builder, eCommerce, Warehouse/Inventory, Project Management, Billing & Accounting, Point of Sale, Human Resources, Marketing, Manufacturing, and more. Apps can run stand-alone, but integrate together into a full-featured ERP when several are installed.

This repository is a fork of the upstream `odoo/odoo` project, kept in sync with the core framework and the ~600+ official Odoo apps, and used as the underlying platform on top of which project-specific custom modules are developed and deployed (see the companion [7thkeys](https://github.com/mdfarhadshahid09/7thkeys) repository for an example of custom modules built on this base).

## 📂 Repository Structure

| Path | Contents |
|---|---|
| `odoo/` | The core Odoo framework — ORM, HTTP layer, tooling, and base services. |
| `addons/` | The official Odoo apps/modules (Accounting, CRM, Sales, Inventory, HR, Website, Point of Sale, Manufacturing, and hundreds more). |
| `setup/` | Installer, packaging (Debian/RPM/Docker), and IoT Box build scripts. |
| `debian/` | Debian packaging metadata. |
| `doc/` | Developer/framework documentation sources. |
| `odoo-bin` | The main executable used to run the Odoo server. |
| `requirements.txt` | Pinned Python dependencies for the officially supported platforms. |

## ⚙️ Requirements

- Python 3 (version pinned per-package in `requirements.txt`, targeting Ubuntu 24.04 / Debian 12 equivalents)
- PostgreSQL
- System/Python dependencies listed in `requirements.txt`

## 🚀 Getting Started

### Clone

```bash
git clone https://github.com/mdfarhadshahid09/odoo.git
cd odoo
```

### Install dependencies

```bash
pip install -r requirements.txt
```

### Run the server

```bash
./odoo-bin --addons-path=addons -d <database_name>
```

For a full standard installation (system packages, PostgreSQL setup, etc.), follow the official [Odoo installation documentation](https://www.odoo.com/documentation/master/administration/install/install.html).

### Adding custom modules

Point `--addons-path` (or your `odoo.conf`) to any additional custom-module repositories — e.g. a companion repo of project-specific addons — alongside this repo's `addons/` folder:

```bash
./odoo-bin --addons-path=addons,/path/to/custom-modules -d <database_name>
```

## 📚 Learning & Documentation

- [Odoo eLearning](https://www.odoo.com/slides)
- [Developer tutorials](https://www.odoo.com/documentation/master/developer/howtos.html)
- [Technical documentation](https://www.odoo.com/documentation/master)

## 🔒 Security

If you believe you have found a security issue, see the [Responsible Disclosure page](https://www.odoo.com/security-report) and get in touch via email as described there.

## 📜 License

See the `LICENSE` and `COPYRIGHT` files in this repository for licensing details (Odoo is dual-licensed under LGPLv3 and the Odoo Enterprise Edition license, depending on which parts of the codebase are used).
