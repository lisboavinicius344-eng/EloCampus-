from flask import Flask

app = Flask(__name__)

@app.route("/")
def inicio():
    return {
        "mensagem": "ELO Campus - Serviço de Armazenamento",
        "status": "online"
    }
if __name__ == "__main__":
    app.run(debug=True,  port=5001)