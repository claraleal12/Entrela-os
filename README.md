# Entrelaços 💙

O Entrelaços é uma aplicação web integrada a serviços da AWS, com autenticação de usuários, gerenciamento de perfil e um assistente virtual com inteligência artificial.

## Funcionalidades

- Autenticação de usuários com Amazon Cognito.
- Consulta e atualização das informações do perfil.
- Persistência de dados utilizando Amazon DynamoDB.
- Comunicação em tempo real por WebSocket.
- Assistente virtual com inteligência artificial.
- Memória de conversas utilizando Amazon S3.
- Integração com o framework Strands Agents.

## Tecnologias utilizadas

**Frontend**
- HTML
- CSS
- JavaScript

**Backend e infraestrutura**
- Python
- Node.js
- AWS Lambda
- Amazon API Gateway
- Amazon DynamoDB
- Amazon S3
- Amazon Cognito
- Amazon EC2
- Application Load Balancer
- Amazon Route 53

**Inteligência artificial**
- Strands Agents
- Google Gemini
- Persistência do histórico de conversas

## Estrutura do projeto

- `frontend/` — interface web.
- `backend/profile/` — API de gerenciamento do perfil.
- `backend/chat/` — função responsável pelo chat WebSocket.
- `agente-ia/` — agente de IA, ferramentas e configuração AWS SAM.

## Arquitetura

A aplicação utiliza o Amazon Cognito para autenticação, o API Gateway para disponibilizar os serviços HTTP e WebSocket e funções AWS Lambda para processar as requisições.

O assistente virtual utiliza Strands Agents integrado ao modelo Gemini. O histórico das conversas é persistido no Amazon S3.

## Segurança

Credenciais, chaves de API e configurações privadas não devem ser incluídas neste repositório. A execução do projeto requer configuração própria dos serviços AWS.

## Projeto acadêmico

Desenvolvido como parte das atividades acadêmicas da UFERSA.

## API REST com Strands Agents

O projeto também possui uma API REST integrada a uma função AWS Lambda com Strands Agents.

- Método: POST
- Recurso: /chat
- Estágio: v1
- Autenticação: Amazon Cognito User Pools
- Modelo de IA: Google Gemini
- Memória persistente: Amazon S3
- Ferramenta: consulta da hora atual de Brasília

O código da Lambda REST está disponível em `backend/rest-chat/`.

A configuração do API Gateway REST foi realizada diretamente na AWS e deve ser recriada em novos ambientes.
