# Examen Final Cloud Computing: IaC con CloudFormation y GitHub Actions

**Universidad Francisco de Paula Santander Ocaña · Ingeniería de Sistemas**
**Docente:** Wilder Andrés Duarte Neira
**Integrantes:** Brian Matheo Alvarez Pacheco (0192219) y Luis Galindo

Infraestructura de **CloudComputing Electiva S.A.** creada solo con CloudFormation y desplegada con GitHub Actions. Está dividida en 6 stacks y 2 workflows.

## Estructura

```
.github/workflows/
├── deploy.yml        # Crea/actualiza los 6 stacks (solo desde main)
└── destroy.yml       # Elimina los 6 stacks en orden inverso (manual)
templates/
├── s3.yml            # Stack 1: bucket privado (app/, logs/deploy/, logs/debug/)
├── iam.yml           # Stack 2: política, rol e Instance Profile
├── security.yml      # Stack 3: VPC, 2 subredes públicas, IGW y Security Groups
├── ec2.yml           # Stack 4: EC2 con Elastic IP, Apache y logs a S3
├── alb-asg.yml       # Stack 5: ALB, Target Group, Launch Template, ASG, Warm Pool
└── automation.yml    # Stack 6: acciones programadas de escalado
app/                  # Proyecto web que se empaqueta en app.zip
README.md
```

## Nomenclatura

| Stack | Nombre en CloudFormation |
|---|---|
| 1 | `S3-Brian-Alvarez-Luis-Galindo` |
| 2 | `IAM-Brian-Alvarez-Luis-Galindo` |
| 3 | `SecurityGroups-Brian-Alvarez-Luis-Galindo` |
| 4 | `EC2-Brian-Alvarez-Luis-Galindo` |
| 5 | `ALB-ASG-Brian-Alvarez-Luis-Galindo` |
| 6 | `Automation-Brian-Alvarez-Luis-Galindo` |

Los recursos siguen el mismo patrón: `VPC-…`, `SG-ALB-…`, `EC2-…`, `ALB-…`, `TG-…`, `LT-…`, `ASG-…`. El bucket se llama `cc-brian-alvarez-luis-galindo-<ID de la cuenta>` porque los nombres de bucket deben ser únicos en todo AWS. El sufijo se cambia en la variable `NAME_PREFIX` de los dos workflows.

## Dependencias entre stacks

Los stacks se comunican con `Outputs` + `Export` y `Fn::ImportValue`:

```
S3 ──► IAM ──┐
             ├──► EC2
Security ────┤
             └──► ALB-ASG ──► Automation
```

`deploy.yml` los crea en ese orden y `destroy.yml` los borra al revés. CloudFormation no permite borrar un stack mientras otro esté usando uno de sus Exports.

## Configuración inicial (una sola vez)

### 1. Usuario de AWS para GitHub Actions
En la consola de AWS, en IAM, creen un usuario (por ejemplo `github-actions-examen`) con *access key*. Para el examen basta con `AdministratorAccess`, porque el workflow crea roles IAM, VPC, EC2, ELB, Auto Scaling y S3.

### 2. Secrets y Environment en GitHub
- *Settings → Environments → New environment* `aws-prod`
  - *Deployment branches and tags*: **Selected branches → `main`**. Con esto solo `main` puede desplegar en AWS.
  - Dentro del environment, *Environment secrets*: `AWS_ACCESS_KEY_ID` y `AWS_SECRET_ACCESS_KEY`.

### 3. Protección de ramas
*Settings → Branches → Add branch ruleset* (o *Branch protection rule*) para **`main`** y para **`develop`**:
- ✅ Require a pull request before merging
  - Required approvals: **1**
  - ✅ Dismiss stale pull request approvals when new commits are pushed
  - ✅ Require approval of the most recent reviewable push
- ✅ Block force pushes
- ✅ Restrict deletions

GitHub no deja que el autor de un PR lo apruebe, así que la aprobación siempre tiene que venir del otro integrante.
> En cuentas gratuitas, las reglas de protección solo se aplican en **repositorios públicos**. Si el repositorio es privado, se necesita GitHub Pro, que viene gratis con el GitHub Student Developer Pack.

## Reparto del trabajo y GitFlow

| | Integrante 1 | Integrante 2 |
|---|---|---|
| Stacks | `s3.yml`, `iam.yml`, `security.yml` | `ec2.yml`, `alb-asg.yml`, `automation.yml` |
| Workflow | `deploy.yml` | `destroy.yml` |
| Rama | `feature/stacks-base-deploy` | `feature/stacks-compute-destroy` |

### Comandos

**Integrante 1** crea el repositorio y la rama `develop`:
```bash
git init && git checkout -b main
git add README.md .gitignore app/
git commit -m "chore: estructura inicial y aplicación web"
git remote add origin https://github.com/<usuario>/<repo>.git
git push -u origin main
git checkout -b develop && git push -u origin develop
```
Luego agrega al compañero en *Settings → Collaborators* y activa las reglas de protección.

**Cada integrante** trabaja en su rama feature y hace commits pequeños, uno por archivo:
```bash
git checkout develop && git pull
git checkout -b feature/stacks-base-deploy      # Integrante 2: feature/stacks-compute-destroy
git add templates/s3.yml && git commit -m "feat(s3): bucket privado para app y logs"
git add templates/iam.yml && git commit -m "feat(iam): política, rol e instance profile"
# ...
git push -u origin feature/stacks-base-deploy
```
Después abre un **Pull Request hacia `develop`** y el otro integrante lo revisa y aprueba.

**Integración final:** cuando los dos PR estén en `develop`, se abre un PR **`develop → main`**. El otro integrante lo aprueba y se hace el merge. Ese merge dispara `deploy.yml`.

## Despliegue

`deploy.yml` corre automáticamente con cada merge a `main` que toque `templates/`, `app/` o el propio workflow. También se puede lanzar a mano desde *Actions → Deploy → Run workflow* sobre `main`. Al final, el resumen de la ejecución muestra los Outputs de los 6 stacks: la URL del ALB, la Elastic IP, etc.

Tiempos aproximados: S3, IAM y Security tardan ~1 min cada uno, EC2 ~2 min y ALB-ASG entre 4 y 6 min.

## Versión 2 del Launch Template

1. En una rama `feature/launch-template-v2`, cambien en `deploy.yml`:
   ```yaml
   APP_VERSION: "2"
   ```
2. Abran un PR a `develop`, el otro lo aprueba, y luego un PR de `develop` a `main`.
3. El deploy actualiza el stack ALB-ASG. CloudFormation crea la **versión 2** del Launch Template y el ASG pasa a usarla (`LatestVersionNumber`).
4. El step *Actualizar instancias a la nueva versión* detecta las instancias que siguen en la versión 1 y lanza un **Instance Refresh**. Este reemplaza las instancias del ASG y del Warm Pool por instancias de la versión 2.
5. La página por el ALB pasa a mostrar **"Versión 2"** con otros colores. En EC2 → Launch Templates → `LT-…` → *Versions* aparecen la 1 y la 2.

## Acciones programadas

Hay cuatro acciones en la zona horaria `America/Bogota`. Se cambian con las variables `CRON_*` de `deploy.yml`:

| Acción | Cron por defecto | Capacidad deseada |
|---|---|---|
| Incremento 1 | `0 8 * * *` | 3 |
| Incremento 2 | `0 12 * * *` | 4 |
| Reducción 1 | `0 14 * * *` | 3 |
| Reducción 2 | `0 18 * * *` | 2 |

Para ver cómo se ejecutan durante las capturas, programen horas cercanas, por ejemplo con 10 minutos de diferencia entre una y otra. El resultado se ve en *EC2 → Auto Scaling Groups → ASG-… → Activity*.

## Logs

Las instancias suben sus logs al bucket:
- `logs/deploy/ec2-estatica-<instance-id>-<fecha>.log`: pasos del despliegue con Instance ID, AZ, IP privada, IP pública y Elastic IP.
- `logs/debug/ec2-estatica-<instance-id>-<fecha>.log`: salida completa del UserData (`set -x`).
- `logs/deploy/asg-…` y `logs/debug/asg-…`: lo mismo para las instancias del ASG.
- `logs/deploy/asg-boot-…`: se genera en cada arranque, por ejemplo cuando una instancia sale del Warm Pool.

## Destrucción

*Actions → Destroy → Run workflow* sobre `main`, escribiendo `DESTRUIR` para confirmar. Borra los stacks en orden inverso y vacía el bucket antes de eliminarlo.

> El ALB, la Elastic IP y las instancias cuestan dinero mientras existan. Destruyan la infraestructura cuando terminen las capturas.

## Decisiones de diseño

- **Red dentro de `security.yml`:** el examen pide 6 stacks y exige que todos los recursos se creen con CloudFormation. Por eso la VPC, las subredes y el IGW van en el stack de seguridad, junto con los Security Groups, como la capa de red y seguridad.
- **Tres Security Groups:** la EC2 pública recibe HTTP desde Internet, el ALB también, y las instancias del ASG **solo** reciben tráfico desde el Security Group del ALB.
- **Mínimo privilegio:** la política permite `s3:GetObject` solo en `app/*` y `s3:PutObject` solo en `logs/*`. Se añade `autoscaling:CompleteLifecycleAction`, limitado al ASG del proyecto, para que la instancia avise que terminó su configuración antes de entrar en servicio o quedar en el Warm Pool.
- **Elastic IP antes que la instancia:** así el UserData conoce la IP fija y espera a que quede asociada antes de registrarla en los logs.
- **Lifecycle hook + Warm Pool:** evita que una instancia del Warm Pool se detenga antes de terminar de instalar la aplicación.
