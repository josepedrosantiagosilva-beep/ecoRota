# Colocar o ecoRota no ar (Render, plano grátis)

O sistema sobe com o servidor Node e o PostgreSQL. Nenhum dado fictício é criado: pontos, materiais e coletas são cadastrados pelo painel.

1. **GitHub:** crie um repositório (pode ser privado) e envie todos os arquivos desta pasta. Não envie `.env` nem `node_modules` (já estão fora do zip e no `.gitignore`).
2. **Render:** em render.com, crie a conta e entre com o GitHub. Clique em **New > Blueprint** e escolha o repositório.
3. O Render lê o `render.yaml` e pede **ADMIN_EMAIL** e **ADMIN_PASSWORD** (mínimo 8 caracteres). Digite os dados do seu login de administrador e clique em **Apply**.
4. Aguarde o deploy (alguns minutos). O link será `https://ecorota-xxxx.onrender.com` e o painel fica em `/admin`.

## Para a apresentação
- O servidor grátis dorme após 15 minutos sem acesso e leva cerca de 1 minuto para acordar. Abra o link alguns minutos antes de começar.
- O banco grátis expira 30 dias após a criação. Crie o deploy perto da data da apresentação.
- Para mudar a senha do admin: altere `ADMIN_PASSWORD` em Environment no Render e reinicie o serviço.
