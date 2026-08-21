---
title: "Error: VFS: Cannot open root device \"null\" or unknown-block(0,0)"
pubDate: 2020-06-20T01:42:00Z
tags: []
legacyUrl: "https://blog.danielcastillo.tech/2020/06/error-vfs-cannot-open-root-device-null.html"
draft: true
---

Después de una actualización, o un reinicio del server con sistema operativo Linux (RHEL/CentOS 7) el sistema no inicia y muestra el siguiente error:  
  
  

```
VFS: Cannot open root device "UUID.." or unknown-block(0,0)
Please append a correct "root=" boot option; here are the available partitions:
Kernel panic - not syncing: VFS: Unable to mount root fs on unknown-block(0,0)
...
Call Trace:
  [<ffffffff81527213>] ? dump_stack+0x6d/0x8d
  [<ffffffff81527213>] ? panic+0xe4/0x254
  [<ffffffff81c27432>] ? mount_block_root+0x1f3/0x2d4
  [<ffffffff81002930>] ? bstat+0x2b0/0x980
  [<ffffffff81c2753d>] ? mount_root0x56/0x5a
```

  
  
Este mensaje puede ocurrir Cualquiera de estos podría ocurrir debido a una instalación incompleta de un paquete de kernel, tal vez debido a un bloqueo / bloqueo del sistema o tal vez debido a que / boot o / tmp / filesystem se están quedando sin espacio.  
Verifique los módulos de terceros presentes en initrd / initramfs, a veces los módulos de terceros pueden causar este tipo de problema.  
O falta la declaración initrd de la declaración de título del nuevo núcleo en /boot/grub/grub.conf, o falta el archivo initrd / initramfs en el directorio / boot.
