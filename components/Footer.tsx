const Footer = () => {
  return (
    <div className="p-10">
      <section className="flex w-full flex-col text-sm">
        <ul className="flex flex-row justify-between">
          <li>Cake®Stack {new Date().getFullYear()}</li>
          <li>Twitter</li>
        </ul>
        <ul className="flex flex-row justify-end">
          <li>Github</li>
        </ul>
      </section>
    </div>
  );
};

export default Footer;
