interface MainBoxProps {
  children: React.ReactNode;
}

const MainBox = ({ children }: MainBoxProps) => (
  <div className="w-full rounded-4xl bg-white p-4 text-left text-black transition-colors dark:bg-slate-800 dark:text-gray-100 sm:p-8">
    {children}
  </div>
);

export default MainBox;
