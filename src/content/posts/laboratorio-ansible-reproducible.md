---
title: "Qué aprendí de mi laboratorio de Ansible reproducible"
description: "Bitácora de la primera fase de mi plan de aprendizaje: entorno aislado con uv, un role con variables por familia, idempotencia y ansible-lint."
pubDate: 2026-12-28
tags: ["ansible", "linux", "iac", "uv", "devops"]
draft: false
---

Hace dos semanas decidí retomar este blog luego de más de cuatro años, para ello volví a armar un laboratorio propio, reproducible, y un plan de 12 semanas que gira alrededor de un solo proyecto integrador, mi infraestructura como código.

El plan tiene cuatro fases, con un máximo de 3 horas diarias de lunes a viernes:

- Ansible y Linux
- Terraform y GCP
- Kubernetes
- Agentes

Este post es la bitácora de la primera fase hasta hoy: lo que ya funciona, lo que se rompió y lo que aprendí. Todavía no cubre los controles CIS completos ni las pruebas con Molecule; eso queda para el siguiente post.

## El entorno: un Mac limpio como nodo de control

Todo se ejecuta desde mi Mac, y todo lo que instalo vive dentro de la carpeta del proyecto, de modo que borrar `.venv` y `collections/` deja la máquina como estaba. Lo único global es [uv](https://docs.astral.sh/uv/); Ansible, `ansible-lint` y sus dependencias viven en el `.venv` del proyecto, con versiones fijadas en `uv.lock`.

Los objetivos son dos VMs locales en UTM (Debian 13 y Red Hat 10) y una VM de Oracle Linux 9 en la nube, a la que por ahora solo le hago lecturas y simulaciones.

**El primer tropiezo.** Tras crear el proyecto, `uv run ansible --version` falló con este error:

```text
error: Failed to build `lab @ file:///.../lab`
  cause: Expected a Python module at: src/lab/__init__.py
```

Por defecto uv trata el proyecto como un paquete instalable e intenta construirlo. Un laboratorio de playbooks no es un paquete, así que se lo dije en `pyproject.toml`:

```toml
[tool.uv]
package = false
```

Con eso `uv run` solo sincroniza dependencias y no construye nada.

**Alias SSH en vez de IPs.** El inventario usa como nombre de host el mismo alias de mi `~/.ssh/config`, así que Ansible hereda la llave y la dirección desde SSH y el repositorio no guarda ninguna IP:

```yaml
all:
  children:
    lab:
      children:
        debian:
          hosts:
            debian13:
        rhel:
          hosts:
            rhel10:
    cloud:
      hosts:
        cloud-vm:
```

El grupo padre `lab` tiene una función de seguridad: con `--limit lab` nada se aplica por accidente en la nube.

**Un `ansible.cfg` mínimo.** Debian 13 usa Python 3.13 y Red Hat 10 usa Python 3.12; el descubrimiento automático del intérprete lo resuelve sin fijar rutas:

```ini
[defaults]
inventory = inventory/hosts.yml
roles_path = roles
collections_path = collections
interpreter_python = auto_silent
result_format = yaml

[ssh_connection]
pipelining = True
```

Con `ansible all -m setup -a 'filter=ansible_pkg_mgr'` confirmé que Debian usa `apt` y Red Hat usa `dnf`, la primera diferencia que un role entre familias tiene que absorber.

**La prueba de reconstrucción.** Mi regla es que si no puedo reconstruir el entorno en menos de 5 minutos, algo no quedó declarado. Borré `.venv` y `collections/`, y lo reconstruí así:

```bash
rm -rf .venv collections
uv sync
uv run ansible-galaxy collection install -r requirements.yml -p collections
```

Tardó 59 segundos con la caché de uv caliente, e instaló `community.general` 14.1.0, entre otras collections.

## Del playbook al role: `base_hardening`

Un role es una carpeta con estructura fija que agrupa tareas, variables, plantillas y handlers, y se aplica con una sola línea. Convertir mi primer playbook en el role `base_hardening` dejó el `site.yml` en seis líneas: dejó de decir cómo se hace y pasó a decir qué se aplica.

```yaml
---
- name: Aplicar base_hardening al laboratorio
  hosts: lab
  become: true
  roles:
    - role: base_hardening
```

El role hace tres cosas: instala paquetes base, crea un grupo y usuarios administradores, y despliega un archivo de configuración de SSH endurecido. Esta es su estructura:

```text
roles/base_hardening/
├── defaults/main.yml      # variables que quien usa el role puede cambiar
├── handlers/main.yml      # recargar sshd solo si cambió la configuración
├── meta/main.yml
├── tasks/
│   ├── main.yml
│   ├── packages.yml
│   ├── users.yml
│   └── ssh.yml
├── templates/10-hardening.conf.j2
└── vars/
    ├── Debian.yml
    └── RedHat.yml
```

### `defaults/` frente a `vars/`

Ambas guardan variables, pero con prioridad muy distinta. Según la documentación de Ansible, los defaults de un role están entre lo más bajo de la lista de precedencia y los extra vars (`-e`) siempre ganan. Mi criterio para elegir:

| Dónde | Prioridad | Qué guardo ahí |
| --- | --- | --- |
| `defaults/main.yml` | Muy baja | Ajustes que quien usa el role debe poder cambiar, como `PermitRootLogin` |
| `vars/` y `include_vars` | Alta | Datos del sistema que no deberían cambiar, como el nombre de un servicio |
| `-e` en la línea de comandos | La más alta | Una prueba puntual |

### Variables por familia de sistema

Debian y Red Hat difieren en detalles que el role tiene que absorber. Dos ejemplos:

| Dato | Debian 13 | Red Hat 10 |
| --- | --- | --- |
| Paquete de vim | `vim` | `vim-enhanced` |
| Servicio de SSH | `ssh` | `sshd` |

En lugar de llenar las tareas de condicionales, cada familia tiene su archivo en `vars/` y el role carga el que corresponde con el fact `os_family`:

```yaml
- name: Cargar variables según la familia del sistema
  ansible.builtin.include_vars: "{{ ansible_facts['os_family'] }}.yml"
```

Usé `include_vars` y no `import_tasks` por una razón concreta: lo que se importa de forma estática se procesa al analizar el playbook, antes de conectar a ningún host, y `os_family` es un fact que solo existe en tiempo de ejecución. Como Oracle Linux también se reporta como familia `RedHat`, el mismo archivo le sirve.

**El error que me enseñó a leer los mensajes completos.** Al simular el role contra Red Hat, falló la carga de variables con `Could not find or access 'RedHat.yml'`. El mensaje listaba cada ruta donde Ansible había buscado, y la primera era `roles/base_hardening/vars/RedHat.yml`: el archivo simplemente no existía. Debian había pasado porque su archivo sí estaba. Desde entonces leo la lista "Searched in" antes de sospechar de cualquier otra cosa.

## Idempotencia: lo que falla cuando usas `command` y `shell`

Un playbook es idempotente si ejecutarlo dos veces deja el mismo estado y la segunda corrida reporta `changed=0`. Para ver la diferencia en lugar de solo leerla, escribí a propósito un playbook que hace tres cosas con `command` y `shell`:

```yaml
- name: Agregar línea con echo
  ansible.builtin.shell: echo 'LAB_BAD=1' >> /tmp/lab_bad.conf

- name: Crear directorio con mkdir
  ansible.builtin.command: mkdir -p /tmp/lab_bad_dir

- name: Crear usuario con useradd
  ansible.builtin.command: useradd labbad
```

Y lo reescribí con módulos, que describen el estado deseado en vez de ejecutar una acción:

```yaml
- name: Asegurar línea en el archivo
  ansible.builtin.lineinfile:
    path: /tmp/lab_bad.conf
    line: LAB_BAD=1
    create: true
    mode: "0644"

- name: Asegurar directorio
  ansible.builtin.file:
    path: /tmp/lab_bad_dir
    state: directory
    mode: "0755"

- name: Asegurar usuario
  ansible.builtin.user:
    name: labbad
    state: present
```

En la primera corrida las tres tareas cambian en ambas versiones. La diferencia aparece en la segunda:

| Qué hace | Con `command` o `shell` | Con módulo |
| --- | --- | --- |
| Agregar una línea a un archivo | `changed`, y la línea queda duplicada | `ok` (`lineinfile`) |
| Crear un directorio | `changed`, aunque nada cambió | `ok` (`file`) |
| Crear un usuario | Falla: el usuario ya existe | `ok` (`user`) |

Las tres filas muestran tres fallos distintos: uno que duplica datos, uno que miente al reportar y uno que rompe el playbook.

**Lo que `--check` no te cuenta.** Al simular el playbook malo con `--check`, `command` y `shell` se omiten (`skipping`) cuando no llevan `creates` ni `removes`. La simulación dice que todo está bien y luego la corrida real cambia cosas. Por eso `--check --diff` predice, pero no garantiza.

**¿Cuándo sí usar `command`?** Cuando no existe un módulo para lo que necesitas. Entonces lo hago idempotente a mano con `creates`, `removes`, `changed_when` y `failed_when`, y dejo escrito por qué. `ansible-lint` ayuda: la regla `no-changed-when` marca cualquier `command` o `shell` que no declare cuándo cuenta como cambio.

## SSH sin quedarte afuera: `validate` y sus límites

Cambiar la configuración de SSH por SSH es una de las formas más fáciles de quedarte fuera de tu propia máquina. El role despliega un archivo propio en `sshd_config.d/` y valida su sintaxis antes de escribirlo:

```yaml
- name: Instalar configuración endurecida de sshd
  ansible.builtin.template:
    src: 10-hardening.conf.j2
    dest: "{{ base_hardening_sshd_config_dir }}/10-hardening.conf"
    owner: root
    group: root
    mode: "0644"
    validate: /usr/sbin/sshd -t -f %s
  notify: Recargar sshd
```

El contenido del template son tres directivas tomadas de variables:

```jinja
# {{ ansible_managed }}
PermitRootLogin {{ base_hardening_ssh_permit_root_login }}
PasswordAuthentication {{ base_hardening_ssh_password_authentication }}
MaxAuthTries {{ base_hardening_ssh_max_auth_tries }}
```

Y el handler recarga el servicio solo si el archivo cambió:

```yaml
- name: Recargar sshd
  ansible.builtin.service:
    name: "{{ base_hardening_ssh_service }}"
    state: reloaded
```

### Lo que `validate` atrapa y lo que no

`validate` ejecuta `sshd -t` sobre un archivo temporal antes de copiarlo al destino. Si lo pruebas con un error de sintaxis, por ejemplo escribiendo `MaxAuthTrys` en lugar de `MaxAuthTries`, la tarea falla, el archivo del servidor no cambia y el handler no corre.

Pero `validate` revisa sintaxis, no intención. Una lista `AllowUsers` perfectamente válida que no te incluya pasa la validación y, al recargar, bloquea tus conexiones nuevas. Las sesiones que ya estaban abiertas sobreviven a una recarga. Por eso, al tocar SSH, mantengo siempre una segunda sesión abierta, y como planes de respaldo tengo la consola de la VM y un clon limpio. Prueba este escenario solo en una VM desechable.

### Por qué el archivo se llama `10-hardening.conf`

Según `man sshd_config`, para cada directiva sshd usa el primer valor que encuentra, y los archivos incluidos desde `sshd_config.d/` se leen en orden alfabético. Algunas imágenes de nube traen un `50-cloud-init.conf` con sus propios valores. Con el prefijo `10-`, mi archivo se lee antes y sus valores ganan.

Para confirmar qué está vigente de verdad, no me fío del archivo: le pregunto al propio servicio.

```bash
sshd -T | grep -Ei '^(permitrootlogin|passwordauthentication|maxauthtries)'
```

## `ansible-lint` y el perfil `production`

Corro `ansible-lint` sobre el role y los playbooks con rutas explícitas (`uv run ansible-lint roles/ site.yml`), y mi meta es que pasen en el perfil `production`. Según la documentación de la herramienta, las reglas se agrupan en perfiles progresivos (`min`, `basic`, `moderate`, `safety`, `shared` y `production`), cada uno más exigente que el anterior. El mensaje "Last profile that met the validation criteria was 'production'" no tiene nada que ver con servidores de producción: significa que el archivo pasó todas las reglas, incluidas las del nivel más alto.

La primera vez que lo corrí sobre el role, reportó 11 errores y el último perfil cumplido era `min`. Ninguno era de lógica:

| Regla | Veces | Causa |
| --- | --- | --- |
| `yaml[new-line-at-end-of-file]` | 8 | Faltaba el salto de línea final |
| `yaml[comments]` | 2 | La cabecera `#SPDX-License-Identifier` que genera `ansible-galaxy role init` no lleva espacio después del `#` |
| `yaml[trailing-spaces]` | 1 | Espacios sobrantes al final de una línea |

Los corregí con unos pocos comandos `sed`, y mi propio arreglo introdujo un error nuevo: al borrar los espacios de una línea final dejé una línea vacía al cierre del archivo, y apareció `yaml[empty-lines]`. Quitar esa línea lo resolvió.

Tres lecciones prácticas:

- El esqueleto de `ansible-galaxy role init` no pasa el lint tal como sale; conviene limpiarlo al crearlo.
- Todas las variables de un role llevan el prefijo del role (`base_hardening_...`), que es lo que la regla `var-naming` espera.
- Correr el lint después de cada cambio pequeño es mucho más barato que acumular errores y corregirlos todos juntos.

## Lo que viene

El siguiente post cierra esta primera fase: los controles CIS aplicados con el role y probados con Molecule y `ansible-lint`. Después planeo un post por fase:

- **Terraform y GCP:** crear la infraestructura con Terraform y configurarla con Ansible usando el inventario dinámico de GCP.
- **Kubernetes:** k3s con GitOps y ArgoCD, desplegando un servicio real desde Git.
- **Agentes:** un agente con LangGraph que consulta mi infraestructura en modo solo lectura y pide aprobación humana antes de proponer cualquier cambio.

Si ves algo que harías distinto, tu corrección me interesa más que tu aplauso.

## Documentación consultada

- [Roles](https://docs.ansible.com/projects/ansible/latest/playbook_guide/playbooks_reuse_roles.html): estructura de carpetas, `main.yml` por defecto y reutilización estática frente a dinámica.
- [Usar variables](https://docs.ansible.com/ansible/latest/playbook_guide/playbooks_variables.html): precedencia de variables.
- [Handlers](https://docs.ansible.com/projects/ansible/latest/playbook_guide/playbooks_handlers.html): `notify` y cuándo se ejecutan.
- [Galaxy Developer Guide](https://docs.ansible.com/ansible/latest/galaxy/dev_guide.html): lo que genera `ansible-galaxy role init`.
- [Configuración de ansible-lint](https://docs.ansible.com/projects/lint/configuring/): reglas y perfiles.
- [uv](https://docs.astral.sh/uv/): gestión de proyectos y entornos de Python.
- `man sshd_config`: orden de lectura de los archivos incluidos y regla del primer valor.
